import { paginate } from 'nestjs-typeorm-paginate';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { toLikePattern } from '@/common/helpers';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { ClientRoleEnums } from '@/auth/enums';
import { Role } from '@/auth/entities/role.entity';
import { Nullable } from '@/common/interface';
import { In, Repository } from 'typeorm';
import {
  UserRolesAndPermisssionsDto,
  RegisterUserDto,
  RegisterUserOptionsDto,
  UpdateProfileDto,
} from '@/users/dto';
import {
  AdminUpdateUserDto,
  FindAdminUsersDto,
} from '@/users/dto/admin-user.dto';
import { User } from '@/users/entities/user.entity';
import { LoginUser } from '@/users/interface/user';
import { StorageService } from '@/storage/services/storage.service';
import { ImagesService } from '@/storage/services/images.service';
import { ImageOptimizerService } from '@/storage/services/image-optimizer.service';

// a profile picture is shown small, no need to keep more
const PROFILE_IMAGE_MAX_SIDE = 512;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly storageService: StorageService,
    private readonly imagesService: ImagesService,
    private readonly imageOptimizer: ImageOptimizerService,
  ) {}

  /**
   * Find all users with pagination
   * @param IPaginationOptions - The pagination parameters
   * @returns An array of users and the total count
   *
   */
  getUsers(): Promise<User[]> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'rolePermission')
      .leftJoinAndSelect('user.permissions', 'permission');

    return query.getMany();
  }

  /**
   * Find a user by id
   * @param cityId - The id of the user to find
   * @returns The found user
   *
   */
  async getUserByUserId(userId: number): Promise<User> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .where('user.userId = :userId', { userId })
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'rolePermission')
      .leftJoinAndSelect('user.permissions', 'permission');

    const user = await query.getOne();

    if (!user) {
      throw new NotFoundException();
    }

    return user;
  }

  /**
   * Find a user by email
   * @param email - The email of the user to find
   * @returns The found user | null
   *
   */
  getUserByEmail(email: string): Promise<Nullable<User>> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .where('user.email = :email', { email })
      .andWhere('user.deletedAt IS NULL')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'rolePermission')
      .leftJoinAndSelect('user.permissions', 'permission')
      .leftJoinAndSelect('user.image', 'image');

    return query.getOne();
  }

  isInMainCompany(email: string): Promise<boolean> {
    return this.userRepository.exists({
      where: { email, company: { isMain: true } },
    });
  }

  /**
   * Find a user by email for log in
   * @param email - The email of the user to find
   * @returns The found user | null
   *
   */
  getUserByEmailForLogIn(email: string): Promise<Nullable<LoginUser>> {
    const query = this.userRepository
      .createQueryBuilder('user')
      .where('user.email = :email', { email })
      .andWhere('user.deletedAt IS NULL')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'rolePermission')
      .leftJoinAndSelect('user.permissions', 'permission');

    query.addSelect('user.password');

    return query.getOne();
  }

  /**
   * Update a user
   * @param userId - The id of the user to update
   * @param UserRolesAndPermisssionsDto - The data to update the user
   * @returns The updated user
   * @throws NotFoundException if the city/user is not found
   *
   */
  async updateUserRolesAndPermissions(
    userId: number,
    dto: UserRolesAndPermisssionsDto,
  ) {
    const user = await this.userRepository.findOne({ where: { userId } });

    if (!user) {
      throw new NotFoundException();
    }

    const { roles, permissions } = dto;

    user.roles = roles ?? user.roles;
    user.permissions = permissions ?? user.permissions;

    return await this.userRepository.save(user);
  }

  /**
   * Update a user
   * @param email - The email of the user to update
   * @param UpdateProfileDto - The data to update the user
   * @returns The updated user
   * @throws NotFoundException if the city/user is not found
   *
   */
  async patchUserProfile(email: string, dto: UpdateProfileDto) {
    const user = await this.userRepository.findOne({ where: { email } });

    if (!user) {
      throw new NotFoundException();
    }

    if (dto.firstName) user.firstName = dto.firstName;
    if (dto.lastName) user.lastName = dto.lastName;
    if (dto.language) user.language = dto.language;
    if (dto.phoneNumber !== undefined) user.phoneNumber = dto.phoneNumber;
    if (dto.dateOfBirth !== undefined) {
      user.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    }

    user.updatedAt = new Date();

    try {
      await this.userRepository.save(user);
    } catch (e) {
      if (e?.code === '23505') {
        throw new ConflictException('Phone number is already used');
      }
      throw e;
    }

    return this.getUserByEmail(email);
  }

  /**
   * Saves the profile picture as a WebP (at most 512x512) in
   * `<production|local>/company-<name>-<id>/users/<userId>/<time>.webp`, the old one is deleted.
   * @throws BadRequestException if the file is missing or the user has no company (the images belong to a company)
   */
  async setProfileImage(email: string, file: Express.Multer.File) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('The image is missing.');
    }

    const user = await this.userRepository.findOne({
      where: { email },
      relations: { company: true, image: true },
    });

    if (!user) {
      throw new NotFoundException();
    }

    if (!user.company) {
      throw new BadRequestException(
        'Only a user of a company can have a profile picture.',
      );
    }

    const optimized = await this.imageOptimizer.toWebp(
      file.buffer,
      PROFILE_IMAGE_MAX_SIDE,
    );
    const old = user.image;

    const image = await this.imagesService.create({
      companyId: user.company.companyId,
      folder: this.storageService.userFolder(user.company, user.userId),
      image: optimized,
      altText: `${user.firstName} ${user.lastName}`,
    });

    try {
      await this.userRepository.update(
        { userId: user.userId },
        { imageId: image.imageId },
      );
    } catch (error) {
      await this.imagesService.remove(image);
      throw error;
    }

    if (old) {
      await this.imagesService.remove(old);
    }

    return this.getUserByEmail(email);
  }

  async removeProfileImage(email: string) {
    const user = await this.userRepository.findOne({
      where: { email },
      relations: { image: true },
    });

    if (!user) {
      throw new NotFoundException();
    }

    if (user.image) {
      await this.userRepository.update(
        { userId: user.userId },
        { imageId: null },
      );
      await this.imagesService.remove(user.image);
    }

    return this.getUserByEmail(email);
  }

  /**
   * Create the user that accepted an invitation
   * @returns The created user without password
   */
  async createInvitedUser(
    email: string,
    dto: { firstName: string; lastName: string; password: string },
    companyId: number,
  ): Promise<User> {
    return this.createUser(
      { email, ...dto },
      { roles: [ClientRoleEnums.USER], companyId },
    );
  }

  getUsersByCompany(companyId: number): Promise<User[]> {
    return this.userRepository
      .createQueryBuilder('user')
      .where('user.companyId = :companyId', { companyId })
      .andWhere('user.deletedAt IS NULL')
      .leftJoinAndSelect('user.roles', 'role')
      .orderBy('user.firstName', 'ASC')
      .getMany();
  }

  /**
   * A page of the users of a company, newest first,
   * searched by first name, last name or email
   */
  async getUsersPageByCompany(companyId: number, query: PaginationQueryDto) {
    const pattern = toLikePattern(query.search);
    const qb = this.userRepository
      .createQueryBuilder('user')
      .where('user.companyId = :companyId', { companyId })
      .andWhere('user.deletedAt IS NULL')
      .leftJoinAndSelect('user.roles', 'role')
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.userId', 'DESC');

    if (pattern) {
      qb.andWhere(
        "(user.firstName ILIKE :pattern OR user.lastName ILIKE :pattern OR user.email ILIKE :pattern OR CONCAT(user.firstName, ' ', user.lastName) ILIKE :pattern)",
        { pattern },
      );
    }

    return paginate(qb, query);
  }

  /**
   * Attach every user without a company to the given one (single company era)
   */
  async assignCompanyToUsersWithout(companyId: number) {
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ companyId })
      .where('company_id IS NULL')
      .execute();
  }

  /** Also a deleted user keeps the email, the column is unique */
  isEmailTaken(email: string): Promise<boolean> {
    return this.userRepository.exists({ where: { email } });
  }

  /** A page of all users of all companies, the deleted ones too (super admin) */
  findPageForAdmin(query: FindAdminUsersDto) {
    const pattern = toLikePattern(query.search);
    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('user.company', 'company')
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.userId', 'DESC');

    if (query.companyId) {
      qb.andWhere('user.companyId = :companyId', {
        companyId: query.companyId,
      });
    }

    if (pattern) {
      qb.andWhere(
        "(user.firstName ILIKE :pattern OR user.lastName ILIKE :pattern OR user.email ILIKE :pattern OR CONCAT(user.firstName, ' ', user.lastName) ILIKE :pattern)",
        { pattern },
      );
    }

    return paginate(qb, query);
  }

  async updateByAdmin(userId: number, dto: AdminUpdateUserDto) {
    const user = await this.findWithRoles(userId);
    const { role, ...data } = dto;

    if (role) {
      this.assertNotSuperAdmin(user);
      const names =
        role === ClientRoleEnums.ADMIN
          ? [ClientRoleEnums.ADMIN, ClientRoleEnums.USER]
          : [ClientRoleEnums.USER];
      user.roles = await this.roleRepository.find({
        where: { name: In(names) },
      });
    }

    Object.assign(user, data, { updatedAt: new Date() });

    try {
      await this.userRepository.save(user);
    } catch (e) {
      if (e?.code === '23505') {
        throw new ConflictException('Email or phone number is already used');
      }
      throw e;
    }

    return true;
  }

  /** Soft delete: the user can not sign in any more, their documents stay */
  async softDeleteByAdmin(userId: number) {
    this.assertNotSuperAdmin(await this.findWithRoles(userId));
    await this.userRepository.update({ userId }, { deletedAt: new Date() });

    return true;
  }

  async restoreByAdmin(userId: number) {
    await this.findWithRoles(userId);
    await this.userRepository.update({ userId }, { deletedAt: null });

    return true;
  }

  private async findWithRoles(userId: number) {
    const user = await this.userRepository.findOne({
      where: { userId },
      relations: { roles: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  private assertNotSuperAdmin(user: User) {
    if (user.roles.some((r) => r.name === ClientRoleEnums.SUPER_ADMIN)) {
      throw new BadRequestException(
        'A super admin can not be deleted or lose the role',
      );
    }
  }

  /**
   * Create a new user
   * @param RegisterUserDto - The data to create a new user
   * @param RegisterUserOptionsDto - The optional addition data for more details
   * @returns The created user without password
   * @throws NotFoundException if the city is not found
   *
   */
  async createUser(
    dto: RegisterUserDto,
    options?: RegisterUserOptionsDto,
  ): Promise<User> {
    const { email, password, firstName, lastName, phone } = dto;

    const salt = await bcrypt.genSalt();
    const hashedPassword =
      password !== null ? await bcrypt.hash(password, salt) : null;
    const user = this.userRepository.create({
      email,
      password: hashedPassword,
      firstName,
      lastName,
      phoneNumber: phone,
      companyId: options?.companyId ?? null,
    });

    if (options?.roles) {
      const roles: Role[] = [];

      for (const role of options.roles) {
        const foundRole = await this.roleRepository.findOne({
          where: { name: role },
        });

        roles.push(foundRole);
      }

      user.roles = roles;
    }

    const newUser = await this.userRepository.save(user);

    delete (newUser as Partial<User>).password;

    return newUser;
  }
}

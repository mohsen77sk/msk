export class User {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  avatar?: string;
  isSuperAdmin?: boolean;

  constructor(input: User) {
    this.id = input.id;
    this.isSuperAdmin = input.isSuperAdmin === true;
    this.firstName = input.firstName;
    this.lastName = input.lastName;
    this.phoneNumber = input.phoneNumber;
    this.avatar = input.avatar;
  }

  get name(): string {
    return this.firstName + ' ' + this.lastName;
  }
}

import { Module } from "@nestjs/common";

import { CountryDataModule } from "../country/country.data.module";
import { USER_CONTACT } from "./domain/ports/user-contact.port";
import { PrismaUserRepository } from "./infrastructure/prisma-user.repository";

/**
 * Leaf data module for the `user` table, for OTHER domains (specs/042): only narrow read ports
 * over the same `PrismaUserRepository` that `UserModule` uses for itself. Imports only the
 * country leaf the adapter needs.
 */
@Module({
  imports: [CountryDataModule],
  providers: [{ provide: USER_CONTACT, useClass: PrismaUserRepository }],
  exports: [USER_CONTACT],
})
export class UserDataModule {}

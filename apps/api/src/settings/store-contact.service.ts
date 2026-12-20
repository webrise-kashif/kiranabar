import { Injectable } from "@nestjs/common";
import type { StoreContact } from "@kiranabar/types";
import { Prisma, type StoreContact as StoreContactRow } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/** There's exactly one row; it's created with the schema's defaults on first use. */
const CONTACT_ID = 1;

const toContact = ({ phone, whatsapp, email, location, hours }: StoreContactRow): StoreContact => ({
  phone,
  whatsapp,
  email,
  location,
  hours,
});

/** How shoppers reach the store: shown across the store and in every email. */
@Injectable()
export class StoreContactService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<StoreContact> {
    try {
      return toContact(
        await this.prisma.storeContact.upsert({
          where: { id: CONTACT_ID },
          create: { id: CONTACT_ID },
          update: {},
        }),
      );
    } catch (err) {
      // On a fresh database every page asks at once, and all but one find
      // the row was created a moment ago: read that one.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return toContact(
          await this.prisma.storeContact.findUniqueOrThrow({ where: { id: CONTACT_ID } }),
        );
      }
      throw err;
    }
  }

  async update(input: StoreContact): Promise<StoreContact> {
    return toContact(
      await this.prisma.storeContact.upsert({
        where: { id: CONTACT_ID },
        create: { id: CONTACT_ID, ...input },
        update: input,
      }),
    );
  }
}

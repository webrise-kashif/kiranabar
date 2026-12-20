import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { StoreContactService } from "./store-contact.service";

const ROW = {
  id: 1,
  phone: "+923344695252",
  whatsapp: "+923344695252",
  email: "kiranabarofficial@gmail.com",
  location: "Islamabad, Pakistan",
  hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
  updatedAt: new Date(),
};

describe("StoreContactService", () => {
  let prisma: { storeContact: { upsert: ReturnType<typeof vi.fn> } };
  let service: StoreContactService;

  beforeEach(() => {
    prisma = { storeContact: { upsert: vi.fn().mockResolvedValue(ROW) } };
    service = new StoreContactService(prisma as unknown as PrismaService);
  });

  it("gives the store's contact details, creating them with the defaults the first time", async () => {
    await expect(service.get()).resolves.toEqual({
      phone: "+923344695252",
      whatsapp: "+923344695252",
      email: "kiranabarofficial@gmail.com",
      location: "Islamabad, Pakistan",
      hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
    });
    expect(prisma.storeContact.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
  });

  it("saves new details", async () => {
    const input = {
      phone: "+923001234567",
      whatsapp: "+923007654321",
      email: "hello@kiranabar.pk",
      location: "Lahore, Pakistan",
      hours: "Every day, 9:00 AM – 9:00 PM",
    };
    prisma.storeContact.upsert.mockResolvedValue({ ...ROW, ...input });

    await expect(service.update(input)).resolves.toEqual(input);
    expect(prisma.storeContact.upsert).toHaveBeenCalledWith({
      where: { id: 1 },
      create: { id: 1, ...input },
      update: input,
    });
  });
});

import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { StoreSettingsDto, StoreSettingsUpdate } from "@shopbns/types";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../core/prisma/prisma.service";

export const STORE_ID = "store";

export const businessProfileSelect = {
  shopName: true,
  address: true,
  phone: true,
  whatsappNumber: true,
  email: true,
  hours: true,
  mapUrl: true,
} as const satisfies Prisma.StoreSettingsSelect;

const settingsSelect = {
  ...businessProfileSelect,
  version: true,
  updatedAt: true,
  deliveryEnabled: true,
  deliveryFlatFeePaise: true,
  freeDeliveryThresholdPaise: true,
  storePickupEnabled: true,
  blockedPincodes: true,
  cashOnDeliveryEnabled: true,
  cashOnDeliveryLimitPaise: true,
  cashOnDeliveryFeePaise: true,
  wholesaleProgramEnabled: true,
  wholesaleApplyLinkVisible: true,
} as const satisfies Prisma.StoreSettingsSelect;

type SettingsRow = Prisma.StoreSettingsGetPayload<{ select: typeof settingsSelect }>;

function settingsDto({ updatedAt, ...settings }: SettingsRow): StoreSettingsDto {
  return { id: STORE_ID, ...settings, updatedAt: updatedAt.toISOString() };
}

export function settingsNotSeeded(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: "STORE_SETTINGS_NOT_INITIALIZED",
    message: "Store settings are not initialized. Run the store seed before editing.",
  });
}

function versionConflict(): ConflictException {
  return new ConflictException({
    code: "STALE_STORE_SETTINGS",
    message:
      "Store settings changed since you opened them. Reload settings before saving again.",
  });
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<StoreSettingsDto> {
    const row = await this.prisma.storeSettings.findUnique({
      where: { id: STORE_ID },
      select: settingsSelect,
    });
    if (!row) throw settingsNotSeeded();
    return settingsDto(row);
  }

  update(
    { version, ...input }: StoreSettingsUpdate,
    adminId: string,
  ): Promise<StoreSettingsDto> {
    return this.prisma.$transaction(async (tx) => {
      const where = { id: STORE_ID };
      const before = await tx.storeSettings.findUnique({ where, select: settingsSelect });
      if (!before) throw settingsNotSeeded();
      if (before.version !== version) throw versionConflict();
      const update = await tx.storeSettings.updateMany({
        where: { ...where, version },
        data: { ...input, version: { increment: 1 } },
      });
      if (update.count !== 1) throw versionConflict();

      const changedFields = (Object.keys(input) as (keyof typeof input)[]).filter(
        (field) => JSON.stringify(before[field]) !== JSON.stringify(input[field]),
      );
      await this.audit.write(
        {
          actorType: "ADMIN",
          actorId: adminId,
          action: "STORE_SETTINGS_UPDATED",
          entityType: "StoreSettings",
          entityId: STORE_ID,
          metadata: { version: version + 1, changedFields },
        },
        tx,
      );
      return settingsDto(
        await tx.storeSettings.findUniqueOrThrow({ where, select: settingsSelect }),
      );
    });
  }
}

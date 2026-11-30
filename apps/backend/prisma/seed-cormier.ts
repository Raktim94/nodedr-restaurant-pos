// Cormier RMS — development data (fictitious customers, demo catalogue of the
// V15.7 interface). Never run in production (CLAUDE.md: no fictitious data in
// production). Usage:
//   CORMIER_SEED_PASSWORD=... [CORMIER_SEED_PIN=....] npx ts-node prisma/seed-cormier.ts
// Without CORMIER_SEED_PIN the staff have no PIN: set them from the station
// administration screen.
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  STAFF_ROLES,
} from '@nodedr-restaurant/types';

const prisma = new PrismaClient();
const R = 'cormier-dev';
const B = 'cormier-dev-plage';

type CatalogItem = {
  id: string;
  n: string;
  fam: string;
  cat: string;
  sub: string;
  p: number;
  st: string | null;
  a: string;
  incl?: number;
  wk?: number;
  u?: string;
};

const STATIONS: Record<string, string> = {
  cuisine: 'Cuisine principale',
  pdj: 'Cuisine petit-déj.',
  bar: 'Bar',
  grill: 'Grill',
};
const STOCK_PLACES = [
  'Store central',
  'Cuisine principale',
  'Cuisine petit-déj.',
  'Bar',
  'Grill',
  'Plage',
  'Cour de réception',
  'En transit',
];
const ZONES = ['Plage', 'Terrasse', 'Restaurant', 'Bar', 'Chambre'];
const STAFF: [string, string, (typeof STAFF_ROLES)[number]][] = [
  ['marie.jean', 'Marie Jean', 'WAITER'],
  ['jocelyn.dorval', 'Jocelyn Dorval', 'WAITER'],
  ['stevenson.paul', 'Stevenson Paul', 'CASHIER'],
  ['rony.louis', 'Rony Louis', 'CHEF'],
  ['nadege.pierre', 'Nadège Pierre', 'BARTENDER'],
  ['guerline.desir', 'Guerline Désir', 'INVENTORY_MANAGER'],
  ['mireille.joseph', 'Mireille Joseph', 'ACCOUNTANT'],
  ['judith.alexis', 'Judith Alexis', 'RESTAURANT_MANAGER'],
  ['direction', 'Direction générale', 'OWNER'],
  ['admin', 'Administrateur IT', 'ADMINISTRATOR'],
];
// Fictitious customers (no real data in development).
const CUSTOMERS = [
  {
    code: 'CL-00128',
    name: 'Jean-Marc Pierre',
    phone: '+509 3712 4410',
    type: 'heberge',
    room: '204',
    doc: ['Passeport', 'RD1209384821'],
  },
  {
    code: 'CL-00131',
    name: 'Famille Dorsainvil',
    phone: '+509 4410 2290',
    type: 'passage',
  },
  {
    code: 'CO-0007',
    name: 'Delta Logistique SA',
    phone: '+509 2813 6000',
    type: 'entreprise',
    doc: ['NIF', '000-112-3317'],
    limit: 150000,
  },
  {
    code: 'CL-00097',
    name: 'Sophie Laurent',
    phone: '+1 305 555 0142',
    type: 'vip',
    room: '112',
    doc: ['Passeport', 'US5543900937'],
  },
  {
    code: 'JBS-014',
    name: 'M. Bayard',
    phone: '+509 3600 1200',
    type: 'jbs',
    limit: 40000,
  },
  {
    code: 'EM-022',
    name: 'Wilner Joseph',
    phone: '+509 3155 7781',
    type: 'employe',
  },
  {
    code: 'CL-00140',
    name: 'Carline Étienne',
    phone: '+509 3890 6644',
    type: 'credit',
    doc: ['Permis', 'PC-77105502'],
    limit: 25000,
  },
];

async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('seed-cormier is for development only');
  const password = process.env.CORMIER_SEED_PASSWORD;
  if (!password || password.length < 10)
    throw new Error('Set CORMIER_SEED_PASSWORD (10+ characters)');
  const pin = process.env.CORMIER_SEED_PIN;
  if (pin && !/^\d{4,8}$/.test(pin))
    throw new Error('CORMIER_SEED_PIN must be 4 to 8 digits');

  for (const p of PERMISSIONS)
    await prisma.permission.upsert({
      where: { key: p.key },
      update: {},
      create: p,
    });
  const perms = new Map(
    (await prisma.permission.findMany()).map((p) => [p.key, p.id]),
  );

  await prisma.restaurant.upsert({
    where: { id: R },
    update: {},
    create: { id: R, name: 'Cormier Plage Resort (dev)', currency: 'HTG' },
  });
  await prisma.branch.upsert({
    where: { id: B },
    update: {},
    create: {
      id: B,
      restaurantId: R,
      name: 'Cormier Plage',
      address: 'Cap-Haïtien, Haïti',
    },
  });

  const roleId = new Map<string, string>();
  for (const name of STAFF_ROLES) {
    const role = await prisma.role.upsert({
      where: { restaurantId_name: { restaurantId: R, name } },
      update: {},
      create: { restaurantId: R, name, label: name.replace(/_/g, ' ') },
    });
    roleId.set(name, role.id);
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: DEFAULT_ROLE_PERMISSIONS[name]
        .map((k) => perms.get(k))
        .filter((id): id is string => !!id)
        .map((permissionId) => ({ roleId: role.id, permissionId })),
    });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const pinHash = pin ? await bcrypt.hash(pin, 12) : null;
  for (const [login, name, role] of STAFF) {
    const email = `${login}@cormier.local`;
    const u = await prisma.user.upsert({
      where: { restaurantId_email: { restaurantId: R, email } },
      update: {},
      create: {
        restaurantId: R,
        roleId: roleId.get(role)!,
        name,
        email,
        passwordHash,
        pinHash,
      },
    });
    await prisma.userBranch.upsert({
      where: { userId_branchId: { userId: u.id, branchId: B } },
      update: {},
      create: { userId: u.id, branchId: B },
    });
  }

  const stationId = new Map<string, string>();
  for (const [key, name] of Object.entries(STATIONS)) {
    const id = `${B}-st-${key}`;
    await prisma.kitchenStation.upsert({
      where: { id },
      update: { name },
      create: { id, branchId: B, name },
    });
    stationId.set(key, id);
  }
  for (const [i, name] of ZONES.entries())
    await prisma.serviceZone.upsert({
      where: { branchId_name: { branchId: B, name } },
      update: {},
      create: { branchId: B, name, sortOrder: i },
    });

  const catalog = JSON.parse(
    readFileSync(join(__dirname, 'cormier', 'catalog.json'), 'utf8'),
  ) as { items: CatalogItem[] };
  const catId = new Map<string, string>();
  for (const [i, item] of catalog.items.entries()) {
    const ck = `${item.fam}|${item.cat}`;
    if (!catId.has(ck)) {
      const id = `${B}-cat-${catId.size + 1}`;
      await prisma.menuCategory.upsert({
        where: { id },
        update: { name: item.cat },
        create: { id, branchId: B, name: item.cat, sortOrder: catId.size },
      });
      catId.set(ck, id);
    }
    const id = `${B}-${item.id}`;
    const data = {
      branchId: B,
      categoryId: catId.get(ck)!,
      stationId: item.st ? (stationId.get(item.st) ?? null) : null,
      name: item.n,
      price: item.p,
      taxRatePercent: 0, // service charge and TCA are added by the Cormier POS
      sortOrder: i,
    };
    await prisma.menuItem.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
    const meta = {
      family: item.fam,
      subcategory: item.sub,
      art: item.a,
      weekend: !!item.wk,
      unit: item.u ?? null,
      included: !!item.incl,
    };
    await prisma.cormierMenuMeta.upsert({
      where: { menuItemId: id },
      update: meta,
      create: { menuItemId: id, ...meta },
    });
  }

  // Étape 4a: demo stock of the V15.7 interface (places, items, recipes).
  // Created once; a re-run never overwrites counted quantities.
  const stockData = JSON.parse(
    readFileSync(join(__dirname, 'cormier', 'stock.json'), 'utf8'),
  ) as {
    items: {
      id: string;
      n: string;
      u: string;
      stock: number;
      min: number;
      cost: number;
      loc: string;
      prepared: boolean;
    }[];
    recipes: Record<string, [string, number][]>;
    preparations: { id: string; plan: number; ing: [string, number][] }[];
    suppliers: {
      id: string;
      n: string;
      cat: string;
      cur: string;
      terms: string;
      rate: number;
      lead: number;
    }[];
    purchaseOrders: {
      sup: string;
      eta: string;
      it: [string, number, number][];
    }[];
    transformations: {
      id: string;
      n: string;
      src: string;
      outs: [string, number, number][];
      last: number;
      loc: string;
      maxH: number;
      tol: number;
    }[];
  };
  const admin = await prisma.user.findFirstOrThrow({
    where: { restaurantId: R, email: 'admin@cormier.local' },
  });
  const placeId = new Map<string, string>();
  for (const [i, name] of STOCK_PLACES.entries()) {
    const l = await prisma.stockLocation.upsert({
      where: { branchId_name: { branchId: B, name } },
      update: {},
      create: { branchId: B, name, sortOrder: i },
    });
    placeId.set(name, l.id);
  }
  const UNIT: Record<string, 'KG' | 'L' | 'PIECE'> = {
    kg: 'KG',
    L: 'L',
    u: 'PIECE',
    botte: 'PIECE',
  };
  // A raw item starts where it is transformed (whole fish at the receiving yard…).
  const trPlace = new Map(stockData.transformations.map((t) => [t.src, t.loc]));
  for (const it of stockData.items) {
    if (trPlace.has(it.id)) it.loc = trPlace.get(it.id)!;
    const id = `${B}-ing-${it.id}`;
    if (await prisma.ingredient.findUnique({ where: { id } })) continue;
    await prisma.$transaction(async (tx) => {
      await tx.ingredient.create({
        data: {
          id,
          branchId: B,
          name: it.n,
          unit: UNIT[it.u] ?? 'PIECE',
          kind: it.prepared ? 'PREPARED' : 'PURCHASED',
          reorderLevel: it.min,
          currentStock: it.stock,
          costPerUnit: it.cost,
          storageLocation: it.loc,
        },
      });
      await tx.stockMovement.create({
        data: {
          branchId: B,
          ingredientId: id,
          type: 'OPENING',
          quantity: it.stock,
          note: 'Stock initial (données de démonstration)',
          locationId: placeId.get(it.loc) ?? null,
          createdById: admin.id,
        },
      });
      if (placeId.has(it.loc))
        await tx.stockLevel.create({
          data: {
            ingredientId: id,
            locationId: placeId.get(it.loc)!,
            quantity: it.stock,
          },
        });
    });
  }
  // Étape 4c: formulas of the prepared items (per unit produced) and the daily plan.
  for (const p of stockData.preparations) {
    const outputIngredientId = `${B}-ing-${p.id}`;
    await prisma.ingredient.update({
      where: { id: outputIngredientId },
      data: { parLevel: p.plan },
    });
    const prep = await prisma.preparation.upsert({
      where: { outputIngredientId },
      update: {},
      create: { branchId: B, outputIngredientId, batchOutputQty: 1 },
    });
    for (const [ing, q] of p.ing)
      await prisma.preparationLine.upsert({
        where: {
          preparationId_ingredientId: {
            preparationId: prep.id,
            ingredientId: `${B}-ing-${ing}`,
          },
        },
        update: {},
        create: {
          preparationId: prep.id,
          ingredientId: `${B}-ing-${ing}`,
          quantity: q,
        },
      });
  }
  // Étape 4e: transformation recipes (standard yields and cost keys to be validated by Cormier).
  for (const t of stockData.transformations)
    await prisma.cormierTransformation.upsert({
      where: { branchId_code: { branchId: B, code: t.id } },
      update: {},
      create: {
        branchId: B,
        code: t.id,
        name: t.n,
        sourceId: `${B}-ing-${t.src}`,
        locationId: placeId.get(t.loc) ?? null,
        outputs: t.outs.map(([o, y, w]) => [`${B}-ing-${o}`, y, w]),
        tolerance: t.tol,
        maxHours: t.maxH,
        lastYield: t.last,
      },
    });
  // Étape 4f-1: demo suppliers and two open purchase orders (created once).
  for (const sp of stockData.suppliers) {
    const id = `${B}-sup-${sp.id}`;
    await prisma.supplier.upsert({
      where: { id },
      update: {},
      create: {
        id,
        branchId: B,
        name: sp.n,
        notes: 'Données de démonstration',
      },
    });
    await prisma.cormierSupplierMeta.upsert({
      where: { supplierId: id },
      update: {},
      create: {
        supplierId: id,
        branchId: B,
        category: sp.cat,
        currency: sp.cur,
        terms: sp.terms,
        leadDays: sp.lead,
        rating: sp.rate,
      },
    });
  }
  if (!(await prisma.purchaseOrder.count({ where: { branchId: B } })))
    for (const [k, po] of stockData.purchaseOrders.entries()) {
      const [d, m] = po.eta.split('/').map(Number);
      await prisma.purchaseOrder.create({
        data: {
          branchId: B,
          supplierId: `${B}-sup-${po.sup}`,
          poNumber: `PO-${String(k + 1).padStart(4, '0')}`,
          status: 'SENT',
          expectedDate: new Date(
            Date.UTC(new Date().getUTCFullYear(), m - 1, d),
          ),
          notes: 'Données de démonstration',
          totalAmount: po.it.reduce((a, [, q, c]) => a + q * c, 0),
          createdById: admin.id,
          items: {
            create: po.it.map(([i, q, c]) => ({
              ingredientId: `${B}-ing-${i}`,
              quantityOrdered: q,
              unitCost: c,
            })),
          },
        },
      });
    }
  for (const [pid, lines] of Object.entries(stockData.recipes)) {
    const menuItemId = `${B}-${pid}`;
    if (!(await prisma.menuItem.findUnique({ where: { id: menuItemId } })))
      continue;
    await prisma.menuItem.update({
      where: { id: menuItemId },
      data: { inventoryTracking: 'RECIPE' },
    });
    for (const [ing, q] of lines)
      await prisma.recipeIngredient.upsert({
        where: {
          menuItemId_ingredientId: {
            menuItemId,
            ingredientId: `${B}-ing-${ing}`,
          },
        },
        update: { quantity: q },
        create: { menuItemId, ingredientId: `${B}-ing-${ing}`, quantity: q },
      });
  }

  for (const c of CUSTOMERS) {
    const exists = await prisma.cormierCustomerProfile.findUnique({
      where: { branchId_code: { branchId: B, code: c.code } },
    });
    if (exists) {
      // Re-run after étape 3b: make the fictitious credit accounts active.
      if (
        !exists.creditStatus &&
        ['entreprise', 'credit', 'jbs', 'employe'].includes(c.type)
      )
        await prisma.cormierCustomerProfile.update({
          where: { customerId: exists.customerId },
          data: {
            creditStatus: 'Actif',
            creditTerms: 30,
            creditResponsible: c.name,
            creditOpenedAt: new Date(),
          },
        });
      continue;
    }
    await prisma.customer.create({
      data: {
        branchId: B,
        name: c.name,
        phone: c.phone,
        cormierProfile: {
          create: {
            branchId: B,
            code: c.code,
            type: c.type,
            room: c.room ?? null,
            idDocType: c.doc?.[0] ?? null,
            idDocNumber: c.doc?.[1] ?? null,
            creditLimit: c.limit ?? 0,
            // Fictitious credit accounts of the V15.7 demo (étape 3b).
            ...(['entreprise', 'credit', 'jbs', 'employe'].includes(c.type)
              ? {
                  creditStatus: 'Actif',
                  creditTerms: 30,
                  creditResponsible: c.name,
                  creditOpenedAt: new Date(),
                }
              : {}),
          },
        },
      },
    });
  }
  console.log(
    `Cormier dev data ready: ${catalog.items.length} items, ${stockData.items.length} stock items, ${CUSTOMERS.length} customers, ${STAFF.length} staff (${pin ? 'with' : 'without'} PIN).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

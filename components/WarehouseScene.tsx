"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ReportPanel, { ReportLine } from "./ReportPanel";
import EscalationBanner from "./EscalationBanner";
import { Marker } from "./Marker";
import {
  AgentIcon,
  BossIcon,
  ManagerIcon,
  ThoughtIcon,
  WarningIcon,
} from "./UiIcons";
import { FurnitureKind, ItemKind, ItemSprite } from "./RoomSprites";
import SpriteRenderer from "./sprites/SpriteRenderer";
import { SpriteEngine } from "./sprites/SpriteEngine";
import {
  PALETTE_ITEMS,
  chooseLiveAgent,
  fallbackManagerPlan,
  paletteItemById,
  rebalanceQueues,
  type ManagerId,
  type ManagerPlanResult,
  type PaletteItemId,
  type PaletteItemRule,
  type WorkCategory,
} from "@/lib/warehouseRules";

import { swarmHandoff, swarmRoles, type SwarmPhase as Phase } from "@/lib/swarmOrchestration";

type AgentState = "idle" | "walking" | "working" | "done";

type Waypoint = { x: number; y: number; label: string };
type PathWall =
  | {
      type: "vertical";
      name: string;
      x: number;
      y1: number;
      y2: number;
      gap?: { y1: number; y2: number };
    }
  | {
      type: "horizontal";
      name: string;
      y: number;
      x1: number;
      x2: number;
      gap?: { x1: number; x2: number };
    };

interface Job {
  id: string;
  sprite: ItemKind;
  /** Color override so books (and clothes) can be sorted by color/type. */
  tint?: string;
  /** Living-room (or in-room) pile this item visually starts from. */
  pile: string;
  /** Multi-step route: walk through transit points, pick up, process, place. */
  route: Waypoint[];
  /** Index of the actual pickup stop. Earlier waypoints are just walking. */
  pickupIndex: number;
  jammed?: boolean;
}

interface AgentRuntime {
  id: string;
  name: string;
  lane: number;
  pos: { x: number; y: number };
  home: { x: number; y: number };
  queue: Job[];
  total: number;
  cleared: number;
  state: AgentState;
  carrying: ItemKind | null;
  carryingTint?: string;
}

interface ZoneRuntime {
  id: string;
  name: string;
  instruction: string | null;
  assignment: BossAssignment | null;
  managerPlanSource: "ai" | "fallback" | null;
  managerActive: boolean;
  agents: AgentRuntime[];
  report: ReportLine[];
  status: "idle" | "working" | "delivered";
  itemsCleared: number;
  playerAdded: number;
  escalationsResolved: number;
  neededHuman: boolean;
  escalationPaused: boolean;
}

interface ScenarioItemGroup {
  id: string;
  label: string;
  managerId: ManagerId;
  room: string;
  pile: string;
  sprite: ItemKind;
  quantity: number;
  workUnits: number;
  traits: string[];
  tint?: string;
  workflow?: WorkCategory;
}

interface ScenarioPile {
  id: string;
  x: number;
  y: number;
  label: string;
}

interface Scenario {
  id: string;
  title: string;
  urgency: string;
  piles: ScenarioPile[];
  groups: ScenarioItemGroup[];
}

interface ManagerPlan {
  id: ManagerId;
  name: string;
  specialty: string;
  agentCount: number;
}

interface BossAssignment {
  managerId: string;
  /** Authoritative: which mess-group ids this manager is responsible for. */
  groupIds: string[];
  workGroups: string[];
  priority: number;
  workload: number;
  rationale: string;
  escalationNotes: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const WALK_FRAME_MS = 130;
const WALK_STRIDE = 14;
const PICKUP_PAUSE = 360;
const CHORE_PAUSE = 430;
const REPORT_PAUSE = 300;

const WALL = "#8d8a82";
const FLOOR = "#c69b63";
const seamH =
  "repeating-linear-gradient(90deg, rgba(47,45,40,0.5) 0 1.5px, transparent 1.5px 40px)";
const seamV =
  "repeating-linear-gradient(0deg, rgba(47,45,40,0.5) 0 1.5px, transparent 1.5px 40px)";

let lineSeq = 0;
const nextId = () => `l${lineSeq++}`;
let jobSeq = 0;
const jobId = () => `j${jobSeq++}`;

// Outside sorting spots: trash that can vs. cannot be recycled.
const OUT_RECYCLE: Waypoint = { x: 46, y: 94, label: "the recycling outside" };
const OUT_LANDFILL: Waypoint = { x: 54, y: 94, label: "the trash outside" };
const hallway = (y: number): Waypoint => ({ x: 50, y, label: "the hallway" });
const LIVING_DOOR = wp(46, 54, "the living-room doorway");
type SourceRoomId = ManagerId | "LIVING";
const PILE_SOURCE_ROOM: Record<string, SourceRoomId> = {
  "lr-clothes": "LIVING",
  "lr-dishes": "LIVING",
  "lr-books": "LIVING",
  "lr-trash": "LIVING",
  "kitchen-trash": "KITCHEN",
  "laundry-trash": "LAUNDRY",
  "office-trash": "OFFICE",
};
const roomDoor = (managerId: ScenarioItemGroup["managerId"]): Waypoint => {
  const room = ROOMS[managerId];
  return wp(54, room.manager?.y ?? 54, `the ${room.name.toLowerCase()} doorway`);
};

// Book colors -> which shelf they get sorted onto in the Office.
const BOOK_COLORS: { tint: string; shelf: string }[] = [
  { tint: "#c0413b", shelf: "the red shelf" },
  { tint: "#2f6db0", shelf: "the blue shelf" },
  { tint: "#3b8f4e", shelf: "the green shelf" },
  { tint: "#d99a2a", shelf: "the yellow shelf" },
];

// Laundry folding baskets, one per clothing type.
const BASKETS: Record<string, { x: number; label: string }> = {
  shirt: { x: 61, label: "the shirts basket" },
  sock: { x: 71, label: "the socks basket" },
  towel: { x: 81, label: "the towels basket" },
};

type FurnDef = {
  kind: FurnitureKind;
  x: number;
  y: number;
  label?: string;
  scale?: number;
};

type RoomDef = {
  id: string;
  name: string;
  rect: { x: number; y: number; w: number; h: number };
  door: "left" | "right";
  tint: string;
  label: { x: number; y: number };
  /** Manager spot + agent home spots — only set for the three worker rooms. */
  manager?: { x: number; y: number };
  agentHomes?: { x: number; y: number }[];
  furniture: FurnDef[];
};

// Four rooms: one big Living room (the mess source) on the left, and the
// three rooms where work actually gets done stacked on the right.
const ROOMS: Record<string, RoomDef> = {
  LIVING: {
    id: "LIVING",
    name: "Living room",
    rect: { x: 4, y: 18, w: 42, h: 72 },
    door: "right",
    tint: "rgba(205,170,135,0.18)",
    label: { x: 7, y: 21 },
    furniture: [
      { kind: "couch", x: 17, y: 82, scale: 0.7 },
      { kind: "couch", x: 35, y: 84, scale: 0.55 },
    ],
  },
  KITCHEN: {
    id: "KITCHEN",
    name: "Kitchen",
    rect: { x: 54, y: 18, w: 42, h: 24 },
    door: "left",
    tint: "rgba(150,180,200,0.16)",
    label: { x: 57, y: 20.5 },
    manager: { x: 58, y: 30 },
    agentHomes: [
      { x: 70, y: 27 },
      { x: 80, y: 27 },
    ],
    furniture: [
      { kind: "sink", x: 87, y: 32, label: "Sink", scale: 0.55 },
      { kind: "cupboard", x: 67, y: 37, label: "Cupboard", scale: 0.55 },
    ],
  },
  LAUNDRY: {
    id: "LAUNDRY",
    name: "Laundry room",
    rect: { x: 54, y: 42, w: 42, h: 24 },
    door: "left",
    tint: "rgba(150,165,225,0.16)",
    label: { x: 57, y: 44.5 },
    manager: { x: 58, y: 54 },
    agentHomes: [
      { x: 69, y: 51 },
      { x: 79, y: 51 },
    ],
    furniture: [
      { kind: "washer", x: 88, y: 52, label: "Washer", scale: 0.55 },
      { kind: "basket", x: 61, y: 61, label: "Shirts", scale: 0.5 },
      { kind: "basket", x: 71, y: 61, label: "Socks", scale: 0.5 },
      { kind: "basket", x: 81, y: 61, label: "Towels", scale: 0.5 },
    ],
  },
  OFFICE: {
    id: "OFFICE",
    name: "Office",
    rect: { x: 54, y: 66, w: 42, h: 24 },
    door: "left",
    tint: "rgba(170,160,205,0.16)",
    label: { x: 57, y: 68.5 },
    manager: { x: 58, y: 78 },
    agentHomes: [
      { x: 70, y: 75 },
      { x: 80, y: 75 },
    ],
    furniture: [
      { kind: "bookshelf", x: 87, y: 80, label: "Shelves (by color)", scale: 0.55 },
    ],
  },
};

const MANAGERS: ManagerPlan[] = [
  {
    id: "KITCHEN",
    name: "Kitchen Dispatcher",
    specialty: "dishes, food mess, recycling, and landfill sorting",
    agentCount: 2,
  },
  {
    id: "LAUNDRY",
    name: "Laundry Dispatcher",
    specialty: "clothes, wet towels, fabric sorting, and laundry-room trash",
    agentCount: 2,
  },
  {
    id: "OFFICE",
    name: "Office Dispatcher",
    specialty: "books, papers, toys, visible clutter, and office trash",
    agentCount: 2,
  },
];

// Actor ids on the canvas engine.
const BOSS_ID = "BOSS";
const mgrId = (zoneId: string) => `MGR_${zoneId}`;

// Static furniture for the whole house (outside bins + every room). Scenarios
// only change the piles, so this list is set on the engine once.
const FURNITURE_LIST: FurnDef[] = [
  { kind: "recycling", x: 46, y: 94, label: "Recycle", scale: 0.45 },
  { kind: "trashcan", x: 54, y: 94, label: "Landfill", scale: 0.45 },
  ...Object.values(ROOMS).flatMap((def) => def.furniture),
];

// Pile anchor points. Scenarios add small bounded jitter to these so the map
// changes immediately while routes remain deterministic for the selected run.
const BASE_PILES: Omit<ScenarioPile, "label">[] = [
  { id: "lr-clothes", x: 13, y: 30 },
  { id: "lr-dishes", x: 32, y: 31 },
  { id: "lr-books", x: 13, y: 58 },
  { id: "lr-trash", x: 31, y: 64 },
  { id: "kitchen-trash", x: 66, y: 26 },
  { id: "laundry-trash", x: 62, y: 47 },
  { id: "office-trash", x: 63, y: 72 },
];

const SCENARIO_PATTERNS = [
  {
    id: "after-party",
    title: "After-party reset",
    urgency: "Visible mess and food smells first.",
    dishes: 6,
    clothes: 3,
    books: 2,
    trash: 7,
    risk: "fragile",
  },
  {
    id: "laundry-explosion",
    title: "Laundry explosion",
    urgency: "Wet laundry can smell, so fabric work moves early.",
    dishes: 2,
    clothes: 8,
    books: 2,
    trash: 4,
    risk: "wet",
  },
  {
    id: "guest-ready-panic",
    title: "Guest-ready panic",
    urgency: "Clear what guests see first, then finish sorting.",
    dishes: 4,
    clothes: 5,
    books: 5,
    trash: 5,
    risk: "unknown",
  },
  {
    id: "kid-chaos",
    title: "Kid chaos",
    urgency: "Toys, books, cups, and floor trash are mixed everywhere.",
    dishes: 4,
    clothes: 4,
    books: 6,
    trash: 6,
    risk: "jam-risk",
  },
  {
    id: "kitchen-disaster",
    title: "Kitchen disaster",
    urgency: "Food mess, dishes, and recycling need the first pass.",
    dishes: 8,
    clothes: 2,
    books: 2,
    trash: 7,
    risk: "sticky",
  },
  {
    id: "mixed-reset",
    title: "Whole-house mixed reset",
    urgency: "Balance all three managers because the mess is spread out.",
    dishes: 4,
    clothes: 5,
    books: 4,
    trash: 5,
    risk: "none",
  },
] as const;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function vary(base: number, spread: number, min = 1, max = 9, randomize = true) {
  if (!randomize) return clamp(base, min, max);
  return clamp(base + Math.floor(Math.random() * (spread * 2 + 1)) - spread, min, max);
}

function pileLabel(id: string) {
  const labels: Record<string, string> = {
    "lr-clothes": "the living-room clothes pile",
    "lr-dishes": "the living-room dishes pile",
    "lr-books": "the living-room book pile",
    "lr-trash": "the living-room trash pile",
    "kitchen-trash": "the kitchen bin",
    "laundry-trash": "the laundry bin",
    "office-trash": "the office bin",
  };
  return labels[id] ?? "the clutter pile";
}

function generateScenario(randomize = true): Scenario {
  const pattern = randomize
    ? SCENARIO_PATTERNS[Math.floor(Math.random() * SCENARIO_PATTERNS.length)]
    : SCENARIO_PATTERNS[0];
  const piles = BASE_PILES.map((p) => ({
    ...p,
    x: randomize ? clamp(p.x + Math.floor(Math.random() * 7) - 3, 9, 90) : p.x,
    y: randomize ? clamp(p.y + Math.floor(Math.random() * 7) - 3, 22, 86) : p.y,
    label: pileLabel(p.id),
  }));

  const dishes = vary(pattern.dishes, 1, 2, 9, randomize);
  const clothes = vary(pattern.clothes, 1, 2, 9, randomize);
  const books = vary(pattern.books, 1, 2, 8, randomize);
  const trash = vary(pattern.trash, 2, 3, 10, randomize);
  const laundryRisk = pattern.risk === "wet" || pattern.risk === "jam-risk";

  const riskTraits =
    pattern.risk === "none" ? [] : pattern.risk === "sticky" ? ["sticky"] : [pattern.risk];

  return {
    id: randomize
      ? `${pattern.id}-${Date.now().toString(36)}-${Math.floor(
          Math.random() * 1000,
        )}`
      : `${pattern.id}-initial`,
    title: pattern.title,
    urgency: pattern.urgency,
    piles,
    groups: ([
      {
        id: "dishes",
        label: "dishes",
        managerId: "KITCHEN",
        room: "Living room",
        pile: "lr-dishes",
        sprite: "plate",
        quantity: dishes,
        workUnits: dishes * 2,
        traits: ["food", ...riskTraits.filter((t) => t === "fragile" || t === "sticky")],
      },
      {
        id: "clothes",
        label: "clothes and towels",
        managerId: "LAUNDRY",
        room: "Living room",
        pile: "lr-clothes",
        sprite: "shirt",
        quantity: clothes,
        workUnits: clothes * 2 + (laundryRisk ? 2 : 0),
        traits: laundryRisk ? ["wet", "jam-risk"] : ["fabric"],
      },
      {
        id: "books",
        label: "books and papers",
        managerId: "OFFICE",
        room: "Living room",
        pile: "lr-books",
        sprite: "book",
        quantity: books,
        workUnits: books,
        traits: pattern.risk === "unknown" ? ["unknown"] : ["sort-by-color"],
      },
      {
        id: "living-trash",
        label: "living-room trash",
        managerId: trash > 6 ? "KITCHEN" : "OFFICE",
        room: "Living room",
        pile: "lr-trash",
        sprite: "trash",
        quantity: Math.ceil(trash / 2),
        workUnits: Math.ceil(trash / 2),
        traits: ["landfill"],
      },
      {
        id: "recycling",
        label: "cans and recycling",
        managerId: "KITCHEN",
        room: "Living room",
        pile: "lr-trash",
        sprite: "can",
        quantity: Math.floor(trash / 2),
        workUnits: Math.floor(trash / 2),
        traits: ["recyclable"],
      },
      {
        id: "kitchen-bin",
        label: "kitchen bin",
        managerId: "KITCHEN",
        room: "Kitchen",
        pile: "kitchen-trash",
        sprite: "trash",
        quantity: vary(2, 1, 1, 4, randomize),
        workUnits: 2,
        traits: ["mixed-trash"],
      },
      {
        id: "laundry-bin",
        label: "laundry bin",
        managerId: "LAUNDRY",
        room: "Laundry room",
        pile: "laundry-trash",
        sprite: "can",
        quantity: vary(2, 1, 1, 4, randomize),
        workUnits: 2,
        traits: ["recyclable"],
      },
      {
        id: "office-bin",
        label: "office bin",
        managerId: "OFFICE",
        room: "Office",
        pile: "office-trash",
        sprite: "trash",
        quantity: vary(2, 1, 1, 4, randomize),
        workUnits: 2,
        traits: ["paper-trash"],
      },
    ] as ScenarioItemGroup[]).filter((g) => g.quantity > 0),
  };
}

function wp(x: number, y: number, label: string): Waypoint {
  return { x, y, label };
}

function job(
  sprite: ItemKind,
  pile: string,
  route: Waypoint[],
  extra: { tint?: string; jammed?: boolean; pickupIndex?: number } = {},
): Job {
  return {
    id: jobId(),
    sprite,
    pile,
    route,
    pickupIndex: extra.pickupIndex ?? 0,
    ...extra,
  };
}

/* Route builders for the three workflows + the shared trash flow. */

// Dishes: living-room pile -> kitchen sink (wash) -> cupboard (put away).
function findPile(scenario: Scenario, id: string): ScenarioPile {
  return scenario.piles.find((p) => p.id === id) ?? {
    id,
    x: 31,
    y: 64,
    label: "the clutter pile",
  };
}

type RoutePlan = { route: Waypoint[]; pickupIndex: number };

function sourceRoomForPile(pile: ScenarioPile): SourceRoomId {
  if (pile.id.startsWith("lr-")) return "LIVING";
  return PILE_SOURCE_ROOM[pile.id] ?? "LIVING";
}

function doorForSourceRoom(roomId: SourceRoomId): Waypoint {
  return roomId === "LIVING" ? LIVING_DOOR : roomDoor(roomId);
}

function pickupRouteFromSource(
  managerId: ScenarioItemGroup["managerId"],
  pile: ScenarioPile,
): RoutePlan & { sourceRoom: SourceRoomId } {
  const managerDoor = roomDoor(managerId);
  const sourceRoom = sourceRoomForPile(pile);
  const sourceDoor = doorForSourceRoom(sourceRoom);
  const route =
    sourceRoom === managerId
      ? [managerDoor, wp(pile.x, pile.y, pile.label)]
      : [
          managerDoor,
          hallway(managerDoor.y),
          hallway(sourceDoor.y),
          sourceDoor,
          wp(pile.x, pile.y, pile.label),
        ];

  return {
    route,
    pickupIndex: route.length - 1,
    sourceRoom,
  };
}

function routeFromSourceToRoom(
  sourceRoom: SourceRoomId,
  destinationRoom: ManagerId,
  destinations: Waypoint[],
): Waypoint[] {
  const sourceDoor = doorForSourceRoom(sourceRoom);
  const destinationDoor = roomDoor(destinationRoom);

  if (sourceRoom === destinationRoom) {
    return [sourceDoor, ...destinations];
  }

  return [
    sourceDoor,
    hallway(sourceDoor.y),
    hallway(destinationDoor.y),
    destinationDoor,
    ...destinations,
  ];
}

function routeFromSourceToOutside(sourceRoom: SourceRoomId, out: Waypoint): Waypoint[] {
  const sourceDoor = doorForSourceRoom(sourceRoom);
  return [sourceDoor, hallway(sourceDoor.y), hallway(88), out];
}

function dishRoute(
  scenario: Scenario,
  managerId: ManagerId,
  pileId = "lr-dishes",
): RoutePlan {
  const P = findPile(scenario, pileId);
  const pickup = pickupRouteFromSource(managerId, P);
  return {
    route: [
      ...pickup.route,
      ...routeFromSourceToRoom(pickup.sourceRoom, "KITCHEN", [
        wp(87, 32, "the sink"),
        wp(67, 37, "the cupboard"),
      ]),
    ],
    pickupIndex: pickup.pickupIndex,
  };
}

// Clothes: living-room pile -> washer (wash) -> folding basket (by type).
function clothesRoute(
  scenario: Scenario,
  managerId: ManagerId,
  type: string,
  pileId = "lr-clothes",
): RoutePlan {
  const P = findPile(scenario, pileId);
  const basket = BASKETS[type] ?? BASKETS.shirt;
  const pickup = pickupRouteFromSource(managerId, P);
  return {
    route: [
      ...pickup.route,
      ...routeFromSourceToRoom(pickup.sourceRoom, "LAUNDRY", [
        wp(88, 52, "the washer"),
        wp(basket.x, 61, basket.label),
      ]),
    ],
    pickupIndex: pickup.pickupIndex,
  };
}

// Books: living-room pile -> bookshelf, shelved by color.
function bookRoute(
  scenario: Scenario,
  managerId: ManagerId,
  shelf: string,
  pileId = "lr-books",
): RoutePlan {
  const P = findPile(scenario, pileId);
  const pickup = pickupRouteFromSource(managerId, P);
  return {
    route: [
      ...pickup.route,
      ...routeFromSourceToRoom(pickup.sourceRoom, "OFFICE", [
        wp(87, 80, shelf),
      ]),
    ],
    pickupIndex: pickup.pickupIndex,
  };
}

function toyRoute(scenario: Scenario, managerId: ManagerId, pileId: string): RoutePlan {
  const P = findPile(scenario, pileId);
  const pickup = pickupRouteFromSource(managerId, P);
  return {
    route: [
      ...pickup.route,
      ...routeFromSourceToRoom(pickup.sourceRoom, "OFFICE", [
        wp(87, 80, "the visible-clutter shelf"),
      ]),
    ],
    pickupIndex: pickup.pickupIndex,
  };
}

function sortedTrashRoute(
  managerId: ScenarioItemGroup["managerId"],
  pile: ScenarioPile,
  out: Waypoint,
): { route: Waypoint[]; pickupIndex: number } {
  const pickup = pickupRouteFromSource(managerId, pile);
  return {
    route: [
      ...pickup.route,
      ...routeFromSourceToOutside(pickup.sourceRoom, out),
    ],
    pickupIndex: pickup.pickupIndex,
  };
}

/**
 * One messy house, three crews. The Living room is buried in piles; the
 * Kitchen, Laundry, and Office crews each carry their kind of item out of the
 * living room, clean or sort it, and put it away. Trash from every room is
 * sorted and taken outside. The Boss splits the whole job across the crews.
 */
function jobsForGroup(scenario: Scenario, group: ScenarioItemGroup): Job[] {
  const pile = findPile(scenario, group.pile);
  const jobs: Job[] = [];
  const workflow =
    group.workflow ??
    (group.id === "dishes"
      ? "dish"
      : group.id === "clothes"
        ? "laundry"
        : group.id === "books"
          ? "book"
          : group.traits.includes("recyclable") || group.id === "recycling"
            ? "recycling"
            : "trash");

  for (let i = 0; i < group.quantity; i++) {
    const jammed = i === 0 && group.traits.includes("jam-risk");

    if (workflow === "dish") {
      const sprite: ItemKind =
        group.sprite === "plate" || group.sprite === "fork" || group.sprite === "cup"
          ? group.sprite
          : (["plate", "fork", "cup"] as ItemKind[])[i % 3];
      const route = dishRoute(scenario, group.managerId, group.pile);
      jobs.push(
        job(sprite, group.pile, route.route, {
          jammed,
          pickupIndex: route.pickupIndex,
        }),
      );
      continue;
    }

    if (workflow === "laundry") {
      const sprite: ItemKind =
        group.sprite === "shirt" || group.sprite === "sock" || group.sprite === "towel"
          ? group.sprite
          : (["shirt", "sock", "towel"] as ItemKind[])[i % 3];
      const route = clothesRoute(scenario, group.managerId, sprite, group.pile);
      jobs.push(
        job(sprite, group.pile, route.route, {
          jammed,
          pickupIndex: route.pickupIndex,
        }),
      );
      continue;
    }

    if (workflow === "book") {
      const color = BOOK_COLORS[i % BOOK_COLORS.length];
      const route = bookRoute(scenario, group.managerId, color.shelf, group.pile);
      jobs.push(
        job("book", group.pile, route.route, {
          tint: color.tint,
          jammed,
          pickupIndex: route.pickupIndex,
        }),
      );
      continue;
    }

    if (workflow === "toy") {
      const route = toyRoute(scenario, group.managerId, group.pile);
      jobs.push(
        job("toy", group.pile, route.route, {
          jammed,
          pickupIndex: route.pickupIndex,
        }),
      );
      continue;
    }

    const isRecycling =
      workflow === "recycling" ||
      group.traits.includes("recyclable") ||
      group.id === "recycling" ||
      group.sprite === "can";
    const route = sortedTrashRoute(
      group.managerId,
      pile,
      isRecycling ? OUT_RECYCLE : OUT_LANDFILL,
    );
    jobs.push(
      job(
        isRecycling ? "can" : "trash",
        group.pile,
        route.route,
        { jammed, pickupIndex: route.pickupIndex },
      ),
    );
  }

  return jobs;
}

// Build the per-manager job queues. When the Boss has produced an allocation
// it is authoritative — each group's jobs go to the manager the Boss assigned
// it to (falling back to the group's default specialty manager otherwise).
function buildZones(
  scenario: Scenario,
  assignments?: BossAssignment[],
): ZoneRuntime[] {
  jobSeq = 0;
  const ownerOf = new Map<string, string>();
  if (assignments) {
    for (const a of assignments) {
      for (const gid of a.groupIds ?? []) {
        if (!ownerOf.has(gid)) ownerOf.set(gid, a.managerId);
      }
    }
  }
  const jobsByManager = new Map<string, Job[]>();
  for (const manager of MANAGERS) jobsByManager.set(manager.id, []);
  for (const group of scenario.groups) {
    const managerId = (ownerOf.get(group.id) as ManagerId | undefined) ?? group.managerId;
    jobsByManager
      .get(managerId)
      ?.push(...jobsForGroup(scenario, { ...group, managerId }));
  }

  const split = (items: Job[]): [Job[], Job[]] => {
    const half = Math.ceil(items.length / 2);
    return [items.slice(0, half), items.slice(half)];
  };

  const mkAgent = (
    id: string,
    name: string,
    lane: number,
    home: { x: number; y: number },
    queue: Job[],
  ): AgentRuntime => ({
    id,
    name,
    lane,
    pos: { ...home },
    home,
    queue,
    total: queue.length,
    cleared: 0,
    state: "idle",
    carrying: null,
  });

  const twoAgentZone = (id: string, jobs: Job[]): ZoneRuntime => {
    const room = ROOMS[id];
    const homes = room.agentHomes!;
    const [q1, q2] = split(jobs);
    return {
      id,
      name: room.name,
      instruction: null,
      assignment: null,
      managerPlanSource: null,
      managerActive: false,
      agents: [
        mkAgent(`${id}1`, `${room.name} · Implementor 1`, 0, homes[0], q1),
        mkAgent(`${id}2`, `${room.name} · Implementor 2`, 1, homes[1], q2),
      ],
      report: [],
      status: "idle",
      itemsCleared: 0,
      playerAdded: 0,
      escalationsResolved: 0,
      neededHuman: false,
      escalationPaused: false,
    };
  };

  // 3 Managers, each running 2 Agents = 6 Agents (+ the Boss = 10 in all).
  return [
    twoAgentZone("KITCHEN", jobsByManager.get("KITCHEN") ?? []),
    twoAgentZone("LAUNDRY", jobsByManager.get("LAUNDRY") ?? []),
    twoAgentZone("OFFICE", jobsByManager.get("OFFICE") ?? []),
  ];
}

// Remaining items in each pile, across every crew, so piles visibly shrink.
function remainingByPile(zones: ZoneRuntime[]): Map<string, Job[]> {
  const map = new Map<string, Job[]>();
  for (const zone of zones) {
    for (const agent of zone.agents) {
      for (const j of agent.queue) {
        const arr = map.get(j.pile) ?? [];
        arr.push(j);
        map.set(j.pile, arr);
      }
    }
  }
  return map;
}

function createWarehouseRun(randomize = true) {
  const scenario = generateScenario(randomize);
  return { scenario, zones: buildZones(scenario) };
}

function warehouseWalls(): PathWall[] {
  const roomWalls = Object.values(ROOMS).flatMap((def): PathWall[] => {
    const { x, y, w, h } = def.rect;
    const gapV = 8;
    const segH = (h - gapV) / 2;
    const gap = { y1: y + segH, y2: y + segH + gapV };

    return [
      { type: "horizontal", name: `${def.name} top wall`, y, x1: x, x2: x + w },
      {
        type: "horizontal",
        name: `${def.name} bottom wall`,
        y: y + h,
        x1: x,
        x2: x + w,
      },
      {
        type: "vertical",
        name: `${def.name} left wall`,
        x,
        y1: y,
        y2: y + h,
        gap: def.door === "left" ? gap : undefined,
      },
      {
        type: "vertical",
        name: `${def.name} right wall`,
        x: x + w,
        y1: y,
        y2: y + h,
        gap: def.door === "right" ? gap : undefined,
      },
    ];
  });

  return [
    ...roomWalls,
    {
      type: "horizontal",
      name: "outside bottom wall",
      y: 90,
      x1: 4,
      x2: 96,
      gap: { x1: 46, x2: 54 },
    },
  ];
}

const PATH_EPS = 0.0001;

function betweenPath(value: number, a: number, b: number) {
  return value >= Math.min(a, b) - PATH_EPS && value <= Math.max(a, b) + PATH_EPS;
}

function segmentCrossesWall(a: { x: number; y: number }, b: Waypoint, wall: PathWall) {
  if (wall.type === "vertical") {
    if (Math.abs(a.x - b.x) < PATH_EPS) return false;
    if (!betweenPath(wall.x, a.x, b.x)) return false;
    const t = (wall.x - a.x) / (b.x - a.x);
    if (t < -PATH_EPS || t > 1 + PATH_EPS) return false;
    const y = a.y + (b.y - a.y) * t;
    if (!betweenPath(y, wall.y1, wall.y2)) return false;
    return !(wall.gap && betweenPath(y, wall.gap.y1, wall.gap.y2));
  }

  if (Math.abs(a.y - b.y) < PATH_EPS) return false;
  if (!betweenPath(wall.y, a.y, b.y)) return false;
  const t = (wall.y - a.y) / (b.y - a.y);
  if (t < -PATH_EPS || t > 1 + PATH_EPS) return false;
  const x = a.x + (b.x - a.x) * t;
  if (!betweenPath(x, wall.x1, wall.x2)) return false;
  return !(wall.gap && betweenPath(x, wall.gap.x1, wall.gap.x2));
}

function crossesWarehouseWall(a: { x: number; y: number }, b: Waypoint) {
  return warehouseWalls().some((wall) => segmentCrossesWall(a, b, wall));
}

function roomAtPoint(point: { x: number; y: number }): SourceRoomId | null {
  for (const def of Object.values(ROOMS)) {
    const { x, y, w, h } = def.rect;
    if (
      point.x > x + PATH_EPS &&
      point.x < x + w - PATH_EPS &&
      point.y > y + PATH_EPS &&
      point.y < y + h - PATH_EPS
    ) {
      return def.id as SourceRoomId;
    }
  }

  return null;
}

function samePoint(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.abs(a.x - b.x) < PATH_EPS && Math.abs(a.y - b.y) < PATH_EPS;
}

function compactWaypoints(points: Waypoint[]) {
  const compacted: Waypoint[] = [];
  for (const point of points) {
    if (!compacted.some((seen) => samePoint(seen, point))) {
      compacted.push(point);
    }
  }
  return compacted;
}

function safeWarehouseLeg(start: { x: number; y: number }, target: Waypoint): Waypoint[] {
  if (!crossesWarehouseWall(start, target)) return [target];

  const startRoom = roomAtPoint(start);
  const targetRoom = roomAtPoint(target);
  const route: Waypoint[] = [];

  if (startRoom) {
    const door = doorForSourceRoom(startRoom);
    route.push(door, hallway(door.y));
  } else if (start.y >= 90) {
    route.push(hallway(88));
  }

  if (targetRoom) {
    const door = doorForSourceRoom(targetRoom);
    route.push(hallway(door.y), door, target);
  } else if (target.y >= 90) {
    route.push(hallway(88), target);
  } else {
    route.push(target);
  }

  return compactWaypoints(route).filter((point) => !samePoint(start, point));
}

function expandWarehouseRoute(
  start: { x: number; y: number },
  route: Waypoint[],
  lane: number,
): Waypoint[] {
  const points: Waypoint[] = [{ ...start, label: "start" }];
  let current = start;

  for (const stop of route) {
    const target = waypointForAgentLane(stop, lane);
    for (const step of safeWarehouseLeg(current, target)) {
      if (!samePoint(current, step)) points.push(step);
      current = step;
    }
  }

  return points;
}

function shouldOffsetWaypoint(stop: Waypoint) {
  return !isTransitStop(stop) && !stop.label.includes("outside");
}

function waypointForAgentLane(stop: Waypoint, lane: number): Waypoint {
  const off = lane === 0 ? -3 : 3;
  return shouldOffsetWaypoint(stop) ? { ...stop, x: stop.x + off } : stop;
}

export function __warehousePathingForTest(): {
  routes: { name: string; points: Waypoint[] }[];
  walls: PathWall[];
} {
  const scenario = generateScenario(false);
  const dishes = scenario.groups.find((group) => group.id === "dishes")!;
  const kitchenBin = scenario.groups.find((group) => group.id === "kitchen-bin")!;
  const dishJob = jobsForGroup(scenario, dishes)[0];
  const reassignedKitchenBinJob = jobsForGroup(scenario, {
    ...kitchenBin,
    managerId: "LAUNDRY",
  })[0];

  return {
    routes: [
      {
        name: "Kitchen lane 1 living-room pickup",
        points: expandWarehouseRoute(
          ROOMS.KITCHEN.agentHomes![1],
          dishJob.route,
          1,
        ),
      },
      {
        name: "Laundry lane 0 reassigned kitchen bin",
        points: expandWarehouseRoute(
          ROOMS.LAUNDRY.agentHomes![0],
          reassignedKitchenBinJob.route,
          0,
        ),
      },
    ],
    walls: warehouseWalls(),
  };
}

function localAssignments(scenario: Scenario): BossAssignment[] {
  return MANAGERS.map((manager, index) => {
    const groups = scenario.groups.filter((g) => g.managerId === manager.id);
    const workload = groups.reduce((sum, g) => sum + g.workUnits, 0);
    const labels = groups.map((g) => g.label);
    const risks = groups
      .flatMap((g) => g.traits)
      .filter((t) => ["wet", "fragile", "unknown", "jam-risk", "sticky"].includes(t));

    return {
      managerId: manager.id,
      groupIds: groups.map((g) => g.id),
      workGroups: labels,
      priority: index + 1,
      workload,
      rationale: `${manager.name} gets ${labels.join(
        ", ",
      )} because that work matches the room specialty and keeps two agents focused.`,
      escalationNotes: risks.length
        ? `Watch for ${Array.from(new Set(risks)).join(", ")}.`
        : "No special escalation risk expected.",
    };
  });
}

function instructionFromAssignment(assignment: BossAssignment): string {
  return `Priority ${assignment.priority}: handle ${assignment.workGroups.join(
    ", ",
  )}. ${assignment.rationale}`;
}

function managerPlanJobs(zone: ZoneRuntime) {
  return zone.agents.flatMap((agent) =>
    agent.queue.map((job) => ({
      id: job.id,
      workUnits: Math.max(1, job.route.length - job.pickupIndex),
      jammed: !!job.jammed,
    })),
  );
}

function applyManagerQueuePlan(zone: ZoneRuntime, plan: ManagerPlanResult) {
  const allJobs = zone.agents.flatMap((agent) => agent.queue);
  const byId = new Map(allJobs.map((job) => [job.id, job]));
  const assigned = new Set<string>();

  for (const agent of zone.agents) {
    const queue = plan.agentQueues.find((q) => q.agentId === agent.id);
    agent.queue =
      queue?.jobIds
        .map((jobId) => {
          const job = byId.get(jobId);
          if (job) assigned.add(jobId);
          return job;
        })
        .filter((job): job is Job => Boolean(job)) ?? [];
    agent.total = agent.queue.length;
    agent.cleared = 0;
    agent.state = "idle";
    agent.carrying = null;
    agent.carryingTint = undefined;
  }

  const leftovers = allJobs.filter((job) => !assigned.has(job.id));
  for (const job of leftovers) {
    const target = zone.agents
      .slice()
      .sort((a, b) => a.queue.length - b.queue.length || a.id.localeCompare(b.id))[0];
    target.queue.push(job);
    target.total += 1;
  }

  zone.managerPlanSource = plan.source;
}

function localFinalReport(zones: ZoneRuntime[], scenario: Scenario): string {
  const lines = zones.map((z) => {
    const added =
      z.playerAdded > 0
        ? ` Included ${z.playerAdded} player-added item${
            z.playerAdded === 1 ? "" : "s"
          }.`
        : "";
    const human = z.neededHuman ? " Human help was needed." : "";
    const escalations =
      z.escalationsResolved > 0
        ? ` ${z.escalationsResolved} manager escalation${
            z.escalationsResolved === 1 ? "" : "s"
          } resolved.`
        : "";
    return `${z.name}: ${z.itemsCleared}/${z.agents.reduce(
      (sum, a) => sum + a.total,
      0,
    )} items cleared.${added}${escalations}${human}`;
  });
  const anyHuman = zones.some((z) => z.neededHuman);
  lines.push(
    anyHuman
      ? `Director report: ${scenario.title} finished with human input on the stuck work.`
      : `Director report: ${scenario.title} finished without human input.`,
  );
  return lines.join("\n");
}

function presenterCue({
  phase,
  finalReport,
  humanNeeded,
  hasLiveDrop,
  hasBossDecision,
}: {
  phase: Phase;
  finalReport: string | null;
  humanNeeded: { zoneId: string; message: string } | null;
  hasLiveDrop: boolean;
  hasBossDecision: boolean;
}) {
  if (finalReport) return "Read the report: completed work, added work, human help.";
  if (humanNeeded) return "This is the human exit point.";
  if (phase === "idle") return "One instruction enters the system. Click Submit.";
  if (hasBossDecision && (phase === "deciding" || phase === "dispatched")) {
    return "Director assigned the rooms. Open the decision to see why.";
  }
  if (phase === "deciding") return "Director is turning your goal into room assignments.";
  if (phase === "dispatched") {
    return "Director assigned the rooms. Open the decision to see why.";
  }
  if (phase === "working") {
    return hasLiveDrop
      ? "New work entered without resetting the run."
      : "Dispatchers split the queues. Try dropping a new item.";
  }
  if (phase === "checkpoint") {
    return "Live-work checkpoint: add another item or finish the rehearsal.";
  }
  if (phase === "summarizing") return "Director is reviewing the room reports.";
  return "Read the report: completed work, added work, human help.";
}

function isInHouseDropZone(x: number, y: number) {
  return x >= 4 && x <= 96 && y >= 18 && y <= 95;
}

function spawnedGroupForPalette(
  item: PaletteItemRule,
  pileId: string,
): ScenarioItemGroup {
  return {
    id: `spawn-group-${pileId}`,
    label: `player-dropped ${item.label.toLowerCase()}`,
    managerId: item.managerId,
    room: "Living room",
    pile: pileId,
    sprite: item.item as ItemKind,
    quantity: 1,
    workUnits: item.category === "dish" || item.category === "laundry" ? 2 : 1,
    traits: item.traits,
    workflow: item.category,
  };
}

function sceneDistance(a: { x: number; y: number }, b: Waypoint) {
  const dx = (b.x - a.x) * 1.6;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function isTransitStop(stop: Waypoint) {
  return stop.label.includes("hallway") || stop.label.includes("doorway");
}

export default function WarehouseScene() {
  const initialRun = useRef(createWarehouseRun(false));
  const [scenario, setScenario] = useState<Scenario>(initialRun.current.scenario);
  const [zones, setZones] = useState<ZoneRuntime[]>(initialRun.current.zones);
  const [phase, setPhase] = useState<Phase>("idle");
  const [bossNote, setBossNote] = useState<string | null>(null);
  const [decompSource, setDecompSource] = useState<"ai" | "fallback" | null>(null);
  const [finalReport, setFinalReport] = useState<string | null>(null);
  const [executiveAccepted, setExecutiveAccepted] = useState(false);
  const [humanNeeded, setHumanNeeded] = useState<{
    zoneId: string;
    message: string;
  } | null>(null);
  const [presenterMode, setPresenterMode] = useState(true);
  const [showJam, setShowJam] = useState(false);
  const [thinkingStep, setThinkingStep] = useState<string | null>(null);
  const [armedItemId, setArmedItemId] = useState<PaletteItemId | null>(null);
  const [dropHint, setDropHint] = useState(
    "Start the swarm first, then drop items while Agents are working.",
  );
  const [liveDropSeen, setLiveDropSeen] = useState(false);
  const [lowPower, setLowPower] = useState(false);

  const scenarioRef = useRef(scenario);
  const zonesRef = useRef(zones);
  const phaseRef = useRef(phase);
  const presenterModeRef = useRef(presenterMode);
  const runningRef = useRef(false);
  const engineRef = useRef<SpriteEngine | null>(null);
  const activeAgentsRef = useRef(new Set<string>());
  const activeZonesRef = useRef(new Set<string>());
  const spawnSeqRef = useRef(0);

  const commit = useCallback(() => {
    setZones(
      zonesRef.current.map((z) => ({
        ...z,
        agents: z.agents.map((a) => ({ ...a, queue: [...a.queue], pos: { ...a.pos } })),
        report: [...z.report],
      })),
    );
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    presenterModeRef.current = presenterMode;
  }, [presenterMode]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setLowPower(media.matches);
    const onChange = () => setLowPower(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    engineRef.current?.setLowPower(lowPower);
  }, [lowPower]);

  // ---- Engine bridges (imperative, no React render) --------------------- //

  // Push one agent's live position/state to the canvas. Called every walk
  // frame so movement never triggers a React render (Task 4 decoupling).
  const syncAgentToEngine = useCallback((agent: AgentRuntime) => {
    engineRef.current?.updateActor(agent.id, {
      x: agent.pos.x,
      y: agent.pos.y,
      state: agent.state,
      carrying: agent.carrying,
      carryingTint: agent.carryingTint,
    });
  }, []);

  // Recompute the shrinking clutter piles from what's still queued.
  const syncPiles = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const remaining = remainingByPile(zonesRef.current);
    engine.setPiles(
      scenarioRef.current.piles.map((p) => {
        const jobs = remaining.get(p.id) ?? [];
        return {
          id: p.id,
          x: p.x,
          y: p.y,
          count: jobs.length,
          items: jobs.slice(0, 8).map((j) => ({ sprite: j.sprite, tint: j.tint })),
        };
      }),
    );
  }, []);

  // (Re)register every actor for the current run: Boss, 3 Managers, 6 Agents.
  const resyncEngine = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const actors: Parameters<SpriteEngine["setActors"]>[0] = [
      { id: BOSS_ID, x: 50, y: 10, label: "Director", state: "sitting" },
    ];
    for (const zone of zonesRef.current) {
      const mgr = ROOMS[zone.id].manager!;
      actors.push({
        id: mgrId(zone.id),
        x: mgr.x,
        y: mgr.y,
        label: "Dispatcher",
        state: "idle",
      });
      for (const agent of zone.agents) {
        actors.push({
          id: agent.id,
          x: agent.pos.x,
          y: agent.pos.y,
          label: agent.name.replace(`${zone.name} · `, ""),
          state: "idle",
        });
      }
    }
    engine.setActors(actors);
    syncPiles();
    engine.setPaths([]);
  }, [syncPiles]);

  const handleReady = useCallback(
    (engine: SpriteEngine) => {
      engineRef.current = engine;
      engine.setLowPower(lowPower);
      engine.setFurniture(FURNITURE_LIST);
      resyncEngine();
    },
    [resyncEngine, lowPower],
  );

  // Boss/Manager states + report paths follow discrete React state, not frames.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const reportActive =
      phase === "working" || phase === "summarizing" || phase === "done";

    engine.updateActor(BOSS_ID, {
      state: phase === "deciding" || reportActive ? "working" : "sitting",
      thought: thinkingStep ?? null,
    });

    const paths: {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      active: boolean;
    }[] = [];
    for (const zone of zones) {
      const managerState = zone.managerActive
        ? zone.status === "delivered"
          ? "done"
          : "working"
        : "idle";
      engine.updateActor(mgrId(zone.id), { state: managerState });

      const mgr = ROOMS[zone.id].manager!;
      paths.push({
        x1: mgr.x,
        y1: mgr.y,
        x2: 50,
        y2: 12,
        active: reportActive && zone.status !== "idle",
      });
      if (humanNeeded?.zoneId === zone.id) {
        paths.push({ x1: mgr.x, y1: mgr.y, x2: 62, y2: 9, active: true });
      }
    }
    engine.setPaths(paths);
  }, [zones, phase, thinkingStep, humanNeeded]);

  const getZone = useCallback(
    (id: string) => zonesRef.current.find((z) => z.id === id)!,
    [],
  );

  const addLine = useCallback(
    (zoneId: string, line: Omit<ReportLine, "id">) => {
      getZone(zoneId).report.push({ id: nextId(), ...line });
    },
    [getZone],
  );

  const walkTo = useCallback(
    async (agent: AgentRuntime, target: Waypoint) => {
      const walkDirectTo = async (next: Waypoint) => {
        const start = { ...agent.pos };
        const frames = Math.max(1, Math.ceil(sceneDistance(start, next) / WALK_STRIDE));

        agent.state = "walking";
        commit(); // panel state -> "moving" once; movement itself is engine-only
        syncAgentToEngine(agent);
        for (let frame = 1; frame <= frames; frame++) {
          const eased = easeInOut(frame / frames);
          agent.pos = {
            x: start.x + (next.x - start.x) * eased,
            y: start.y + (next.y - start.y) * eased,
          };
          syncAgentToEngine(agent);
          await sleep(WALK_FRAME_MS);
        }

        agent.pos = { x: next.x, y: next.y };
        syncAgentToEngine(agent);
      };

      for (const next of safeWarehouseLeg(agent.pos, target)) {
        await walkDirectTo(next);
      }
    },
    [commit, syncAgentToEngine],
  );

  // ---- One agent works its queue, following each job's multi-step route ----
  const runAgent = useCallback(
    async (zoneId: string, agentId: string) => {
      if (activeAgentsRef.current.has(agentId)) return;
      activeAgentsRef.current.add(agentId);
      const zone = getZone(zoneId);
      const agent = zone.agents.find((a) => a.id === agentId)!;

      try {
        while (agent.queue.length > 0) {
          while (getZone(zoneId).escalationPaused) {
            agent.state = "idle";
            commit();
            syncAgentToEngine(agent);
            await sleep(250);
          }

        const j = agent.queue[0];
        const name = j.sprite;

        for (let i = 0; i < j.route.length; i++) {
          const stop = j.route[i];
          await walkTo(agent, waypointForAgentLane(stop, agent.lane));

          // A tangled load at pickup: escalate to the Manager, who resolves it.
          if (i === j.pickupIndex && j.jammed) {
            addLine(zoneId, {
              text: `${agent.name} hit a tangled ${name} → escalated to Dispatcher.`,
              tone: "escalation",
            });
            commit();
            await sleep(CHORE_PAUSE);
            addLine(zoneId, {
              text: `Dispatcher sorted out the tangle.`,
              tone: "escalation",
              reviewed: true,
            });
            zone.escalationsResolved += 1;
            commit();
            await sleep(CHORE_PAUSE);
          }

          const isPickup = i === j.pickupIndex;
          const isDropoff = i === j.route.length - 1;
          const shouldPause =
            isPickup || isDropoff || (i > j.pickupIndex && !isTransitStop(stop));

          if (shouldPause) {
            agent.state = "working";
            commit();
            syncAgentToEngine(agent);
            await sleep(isPickup ? PICKUP_PAUSE : CHORE_PAUSE);
          }

          if (isPickup) {
            agent.carrying = j.sprite;
            agent.carryingTint = j.tint;
            commit();
            syncAgentToEngine(agent);
            await sleep(REPORT_PAUSE * 0.35);
          }
        }

        // Placed at the final stop.
        const dest = j.route[j.route.length - 1].label;
        agent.carrying = null;
        agent.carryingTint = undefined;
        agent.queue.shift();
        agent.cleared += 1;
        zone.itemsCleared += 1;
        addLine(zoneId, {
          text: `${agent.name} took a ${name} to ${dest} → submitted to Dispatcher for review.`,
          reviewed: true,
        });

        if (agent.queue.length === 0) {
          agent.state = "idle";
          const rebalance = rebalanceQueues({
            agents: zone.agents.map((a) => ({
              id: a.id,
              queueLength: a.queue.length,
              state: a.id === agent.id ? "idle" : a.state,
            })),
          });
          if (rebalance?.toAgentId === agent.id) {
            const donor = zone.agents.find((a) => a.id === rebalance.fromAgentId);
            const moved = donor?.queue.pop();
            if (donor && moved) {
              donor.total = Math.max(donor.cleared + donor.queue.length, donor.total - 1);
              agent.queue.push(moved);
              agent.total += 1;
              addLine(zoneId, {
                text: `Dispatcher reassigned 1 item to ${agent.name}.`,
                tone: "escalation",
                reviewed: true,
              });
            }
          }
        }

        commit();
        syncAgentToEngine(agent);
        syncPiles();
        await sleep(REPORT_PAUSE);
      }

        await walkTo(agent, { ...agent.home, label: "home station" });
        agent.state = "done";
        commit();
        syncAgentToEngine(agent);
      } finally {
        activeAgentsRef.current.delete(agentId);
      }
    },
    [commit, addLine, getZone, walkTo, syncAgentToEngine, syncPiles],
  );

  const runZone = useCallback(
    async (zoneId: string) => {
      if (activeZonesRef.current.has(zoneId)) return;
      activeZonesRef.current.add(zoneId);
      const zone = getZone(zoneId);
      zone.status = "working";
      zone.managerActive = true;
      commit();

      try {
        for (const agent of zone.agents) {
          if (agent.queue.length > 0) void runAgent(zoneId, agent.id);
        }

        while (
          zone.agents.some((agent) => agent.queue.length > 0) ||
          zone.agents.some((agent) => activeAgentsRef.current.has(agent.id)) ||
          zone.escalationPaused
        ) {
          for (const agent of zone.agents) {
            if (agent.queue.length > 0 && !activeAgentsRef.current.has(agent.id)) {
              void runAgent(zoneId, agent.id);
            }
          }
          await sleep(250);
        }

        addLine(zoneId, {
          text: `Dispatcher verified the queue is clear and sent the ${zone.name} report to the Director.`,
          tone: "success",
          reviewed: true,
        });
        zone.status = "delivered";
        commit();
        await sleep(REPORT_PAUSE);
      } finally {
        activeZonesRef.current.delete(zoneId);
      }
    },
    [commit, runAgent, addLine, getZone],
  );

  const planManagerQueues = useCallback(
    async (zone: ZoneRuntime) => {
      const jobs = managerPlanJobs(zone);
      if (jobs.length === 0) return;

      const agents = zone.agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        queueLength: agent.queue.length,
        state: agent.state,
      }));

      let plan: ManagerPlanResult;
      try {
        const res = await fetch("/api/manager-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            managerId: zone.id,
            managerName: `${zone.name} Dispatcher`,
            instruction: zone.instruction ?? "Clean the house",
            jobs,
            agents,
          }),
        });
        plan = (await res.json()) as ManagerPlanResult;
        if (!plan.agentQueues?.length) {
          plan = fallbackManagerPlan({
            managerId: zone.id as ManagerId,
            jobs,
            agents,
          });
        }
      } catch (err) {
        console.error("[warehouse] manager plan request failed:", err);
        plan = fallbackManagerPlan({
          managerId: zone.id as ManagerId,
          jobs,
          agents,
        });
      }

      applyManagerQueuePlan(zone, plan);
      addLine(zone.id, {
        text: `Dispatcher assigned ${jobs.length} item${
          jobs.length === 1 ? "" : "s"
        } across two Agents. ${plan.rationale}`,
        reviewed: true,
      });
    },
    [addLine],
  );

  const finishRehearsal = useCallback(async () => {
    setPhase("summarizing");
    setBossNote("Every Dispatcher reported in. The Director is assembling the result...");
    await sleep(500);
    setFinalReport(localFinalReport(zonesRef.current, scenarioRef.current));
    setBossNote("Report presented. The Executive decides whether to accept it.");
    setPhase("done");
    runningRef.current = false;
  }, []);

  const finishWhenNoWork = useCallback(async () => {
    while (
      activeZonesRef.current.size > 0 ||
      activeAgentsRef.current.size > 0 ||
      zonesRef.current.some((zone) =>
        zone.agents.some((agent) => agent.queue.length > 0),
      )
    ) {
      await sleep(250);
    }
    if (presenterModeRef.current) {
      setPhase("checkpoint");
      setBossNote("All queues are clear. Add live work or finish the rehearsal.");
      setDropHint("Pick an item to add live work, or finish the rehearsal when you are ready.");
      runningRef.current = false;
      return;
    }
    await finishRehearsal();
  }, [finishRehearsal]);

  const dropSpawnedItem = useCallback(
    async (itemId: PaletteItemId, x: number, y: number) => {
      const item = paletteItemById(itemId);
      if (!item) return;
      if (phaseRef.current === "idle") {
        setDropHint("Click Submit to start the swarm, then drop items while Agents are working.");
        return;
      }
      if (
        phaseRef.current !== "working" &&
        phaseRef.current !== "checkpoint"
      ) {
        setDropHint("Wait for the current decision step to finish, then drop the item.");
        return;
      }
      if (!isInHouseDropZone(x, y)) {
        setDropHint("Drop items inside the house so the swarm can see them.");
        return;
      }

      const seq = ++spawnSeqRef.current;
      const pileId = `lr-spawn-${seq}`;
      const pile: ScenarioPile = {
        id: pileId,
        x,
        y,
        label: `the player-dropped ${item.label.toLowerCase()}`,
      };
      const group = spawnedGroupForPalette(item, pileId);
      const nextScenario: Scenario = {
        ...scenarioRef.current,
        piles: [...scenarioRef.current.piles, pile],
        groups: [...scenarioRef.current.groups, group],
      };
      scenarioRef.current = nextScenario;
      setScenario(nextScenario);
      setFinalReport(null);
      setLiveDropSeen(true);
      setDropHint(`${item.label} dropped. Click again to drop another ${item.label.toLowerCase()}, or pick a different item.`);

      engineRef.current?.dropItem(`drop-${seq}`, item.item as ItemKind, x, y);
      await sleep(620);

      const job = jobsForGroup(nextScenario, group)[0];
      const zone = getZone(item.managerId);
      const target = chooseLiveAgent(
        zone.agents.map((agent) => ({
          id: agent.id,
          name: agent.name,
          queueLength: agent.queue.length,
          state: agent.state,
        })),
      );
      const agent = zone.agents.find((a) => a.id === target?.id) ?? zone.agents[0];

      zone.playerAdded += 1;
      zone.status = "working";
      zone.managerActive = true;
      agent.queue.push(job);
      agent.total += 1;
      addLine(zone.id, {
        text: `Player dropped a ${item.label.toLowerCase()}; Dispatcher added it to ${agent.name}.`,
        reviewed: true,
      });
      commit();
      syncPiles();

      const wasRunning = runningRef.current;
      if (!wasRunning) {
        runningRef.current = true;
        setPhase("working");
        setBossNote("Player added new work. The room Dispatcher is assigning an Implementor.");
      }

      if (!activeZonesRef.current.has(zone.id)) {
        void runZone(zone.id);
      }

      if (!wasRunning) {
        void finishWhenNoWork();
      }
    },
    [addLine, commit, finishWhenNoWork, getZone, runZone, syncPiles],
  );

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    activeAgentsRef.current.clear();
    activeZonesRef.current.clear();

    lineSeq = 0;
    const nextRun = createWarehouseRun();
    scenarioRef.current = nextRun.scenario;
    zonesRef.current = nextRun.zones;
    setScenario(nextRun.scenario);
    commit();
    resyncEngine();
    setFinalReport(null);
    setExecutiveAccepted(false);
    setHumanNeeded(null);
    setDecompSource(null);
    setThinkingStep("Scanning the mess...");
    setArmedItemId(null);
    setDropHint("The Director is scoping the work. Items unlock when Implementors start.");
    setLiveDropSeen(false);

    setPhase("deciding");
    setBossNote("Director is deciding how to split the work...");
    const decideStart = Date.now();
    const thoughts = [
      "Scanning the mess...",
      "Grouping dishes, laundry, books, and trash...",
      "Scoping work across 3 room Dispatchers...",
      "Checking escalation risks...",
    ];
    let thoughtIndex = 0;
    const thinkingTimer = window.setInterval(() => {
      thoughtIndex = (thoughtIndex + 1) % thoughts.length;
      setThinkingStep(thoughts[thoughtIndex]);
    }, 950);

    let assignments: BossAssignment[];
    try {
      const res = await fetch("/api/boss-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: "Clean the house",
          scenario: nextRun.scenario,
          managers: MANAGERS,
        }),
      });
      const data = (await res.json()) as {
        assignments: BossAssignment[];
        source: "ai" | "fallback";
      };
      setDecompSource(data.source);
      assignments = data.assignments?.length
        ? data.assignments
        : localAssignments(nextRun.scenario);
    } catch (err) {
      console.error("[warehouse] boss plan request failed:", err);
      assignments = localAssignments(nextRun.scenario);
      setDecompSource("fallback");
    } finally {
      window.clearInterval(thinkingTimer);
      setThinkingStep(null);
    }

    // The Boss's allocation is authoritative: rebuild the crews around it so the
    // assigned Manager's agents actually carry out each group's work.
    zonesRef.current = buildZones(nextRun.scenario, assignments);
    for (const assignment of assignments) {
      const zone = zonesRef.current.find((z) => z.id === assignment.managerId);
      if (zone) {
        zone.assignment = assignment;
        zone.instruction = instructionFromAssignment(assignment);
      }
    }
    await Promise.all(zonesRef.current.map((zone) => planManagerQueues(zone)));
    commit();
    resyncEngine();

    const decideElapsed = Date.now() - decideStart;
    if (decideElapsed < 1800) await sleep(1800 - decideElapsed);

    setBossNote("Director assigned a plan to each room Dispatcher.");
    setPhase("dispatched");
    commit();
    await sleep(900);

    setPhase("working");
    setDropHint("Pick an item, then click anywhere in the house to add live work.");
    await Promise.all(zonesRef.current.map((z) => runZone(z.id)));
    await finishWhenNoWork();
  }, [commit, runZone, resyncEngine, planManagerQueues, finishWhenNoWork]);

  const reset = useCallback(() => {
    const resettablePhase = presenterModeRef.current
      ? phaseRef.current === "checkpoint"
      : phaseRef.current === "done";
    if (runningRef.current || !resettablePhase) return;
    lineSeq = 0;
    const nextRun = createWarehouseRun();
    activeAgentsRef.current.clear();
    activeZonesRef.current.clear();
    spawnSeqRef.current = 0;
    scenarioRef.current = nextRun.scenario;
    zonesRef.current = nextRun.zones;
    setScenario(nextRun.scenario);
    commit();
    resyncEngine();
    setPhase("idle");
    setBossNote(null);
    setFinalReport(null);
    setExecutiveAccepted(false);
    setHumanNeeded(null);
    setDecompSource(null);
    setThinkingStep(null);
    setArmedItemId(null);
    setDropHint("Start the swarm first, then drop items while Agents are working.");
    setLiveDropSeen(false);
  }, [commit, resyncEngine]);

  const finishPresenterRehearsal = useCallback(() => {
    if (!presenterModeRef.current || phaseRef.current !== "checkpoint") return;
    runningRef.current = true;
    void finishRehearsal();
  }, [finishRehearsal]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setArmedItemId(null);
        setDropHint("Item canceled. Pick another item to drop.");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const triggerJam = useCallback(
    (zoneId: string) => {
      const zone = getZone(zoneId);
      if (zone.status !== "working" || zonesRef.current.some((room) => room.escalationPaused)) return;
      zone.escalationPaused = true;
      zone.neededHuman = true;
      addLine(zoneId, {
        text: `Agent hit a stuck item → escalated to Dispatcher.`,
        tone: "escalation",
      });
      addLine(zoneId, {
        text: `Dispatcher could not resolve it → escalated to Director.`,
        tone: "escalation",
      });
      addLine(zoneId, {
        text: `Director cannot change the objective → escalated to the Executive.`,
        tone: "escalation",
      });
      commit();
      setHumanNeeded({
        zoneId,
        message: `${zone.name}: a stuck item reached you, the Executive. It needs your decision.`,
      });
    },
    [commit, addLine, getZone],
  );

  const resolveHuman = useCallback(() => {
    if (!humanNeeded) return;
    const zone = getZone(humanNeeded.zoneId);
    zone.escalationPaused = false;
    addLine(humanNeeded.zoneId, {
      text: `Executive resolved the escalation. The Dispatcher can resume work.`,
      tone: "success",
      reviewed: true,
    });
    commit();
    setHumanNeeded(null);
  }, [humanNeeded, commit, addLine, getZone]);

  const busy =
    phase === "deciding" ||
    phase === "dispatched" ||
    phase === "working" ||
    phase === "checkpoint" ||
    phase === "summarizing";
  const paletteEnabled =
    phase === "working" || (presenterMode && phase === "checkpoint");
  const resetEnabled = presenterMode ? phase === "checkpoint" : phase === "done";
  const activePresenterCue = presenterCue({
    phase,
    finalReport,
    humanNeeded,
    hasLiveDrop: liveDropSeen || zones.some((zone) => zone.playerAdded > 0),
    hasBossDecision: zones.some((zone) => zone.assignment),
  });

  const handoff = swarmHandoff(phase, {
    reported: zones.filter((zone) => zone.status === "delivered").length,
    cleared: zones.reduce((count, zone) => count + zone.itemsCleared, 0),
    blocked: Boolean(humanNeeded),
    accepted: executiveAccepted,
  });

  return (
    <div className="flex flex-col gap-4">
      <ItemPalette
        selectedId={armedItemId}
        hint={dropHint}
        disabled={!paletteEnabled}
        onSelect={(id) => {
          if (!paletteEnabled) {
            setDropHint("Start the swarm first, then drop items while Agents are working.");
            return;
          }
          setArmedItemId(id);
          const item = paletteItemById(id);
          setDropHint(
            item
              ? `${item.label} armed. Click anywhere in the house to keep dropping it.`
              : "Pick an item, then click anywhere in the house to add work.",
          );
        }}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) run();
        }}
        className="flex flex-wrap items-center gap-3 rounded-lg border border-[#474747] bg-[#191919] p-3 shadow-sm"
      >
        <div className="min-w-[220px] flex-1 rounded-lg border border-[#474747] bg-[#0A0A0A] px-3 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
            Your instruction as Executive
          </p>
          <p className="text-sm font-semibold text-[#F7F7F7]">Clean the house</p>
        </div>
        <div className="rounded-lg border border-[#3A7CA5]/40 bg-[#3A7CA5]/15 px-3 py-2 text-sm">
          <span className="font-semibold text-[#b6e2f6]">{scenario.title}</span>
          <span className="ml-2 text-xs text-[#8cc7e6]">{scenario.urgency}</span>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-[#3A7CA5] px-5 py-2 text-sm font-semibold text-white transition enabled:hover:bg-[#1ABCBD] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Submit
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={!resetEnabled}
          className="rounded-md border border-[#474747] px-4 py-2 text-sm font-semibold text-zinc-300 transition enabled:hover:bg-[#474747]/40 disabled:opacity-50"
        >
          Reset
        </button>
        {presenterMode && phase === "checkpoint" ? (
          <button
            type="button"
            onClick={finishPresenterRehearsal}
            className="rounded-md bg-[#1ABCBD] px-4 py-2 text-sm font-semibold text-[#0A0A0A] transition hover:bg-[#7de7df]"
          >
            Finish rehearsal
          </button>
        ) : null}
        <label className="ml-auto flex items-center gap-2 text-xs text-zinc-500">
          <input
            className="accent-[#3A7CA5]"
            type="checkbox"
            checked={lowPower}
            onChange={(e) => setLowPower(e.target.checked)}
          />
          Low Power
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          <input
            className="accent-[#3A7CA5]"
            type="checkbox"
            checked={presenterMode}
            disabled={phase === "checkpoint"}
            onChange={(e) => {
              setPresenterMode(e.target.checked);
              if (!e.target.checked) setShowJam(false);
            }}
          />
          Presenter mode
        </label>
        {presenterMode ? (
          <label className="flex items-center gap-2 text-xs text-zinc-500">
            <input
              className="accent-[#3A7CA5]"
              type="checkbox"
              checked={showJam}
              onChange={(e) => setShowJam(e.target.checked)}
            />
            Show Jam controls
          </label>
        ) : null}
      </form>

      <section aria-labelledby="swarm-handoff" className="rounded-lg border border-[#474747] bg-[#191919] p-3">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="swarm-handoff" className="text-sm font-bold">Who owns the work?</h2>
          <p className="text-xs text-zinc-300">Goals go down. Results and blockers come back up.</p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {swarmRoles.map((role, index) => (
            <li key={role.name} className="rounded-md border border-[#474747] bg-[#0A0A0A] px-3 py-2">
              <p className="text-sm font-bold text-[#F7F7F7]">{role.name} <span className="font-normal text-zinc-400">· {role.alias}</span></p>
              <p className="mt-1 text-xs text-zinc-300">{role.owns}</p>
              <p className="mt-2 text-xs font-semibold text-[#7de7df]" data-handoff={role.name}>{handoff[index]}</p>
            </li>
          ))}
        </ol>
      </section>

      {presenterMode ? (
        <div className="rounded-lg border border-[#1ABCBD]/50 bg-[#1ABCBD]/10 p-3 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-[#1ABCBD]">
            Presenter cue
          </p>
          <p className="mt-1 text-base font-semibold text-[#F7F7F7]">
            {activePresenterCue}
          </p>
        </div>
      ) : null}

      {/* Boss panel */}
      <div className="rounded-lg border border-[#474747] bg-[#191919] p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <BossIcon className="h-8 w-8 shrink-0 text-[#3A7CA5]" />
          <div>
            <p className="text-sm font-bold text-[#F7F7F7]">Director</p>
            <p className="text-sm text-zinc-300">
              {bossNote ?? "Waiting for an instruction from the human."}
              {phase === "deciding" ? (
                <span className="ml-1 inline-block animate-pulse-soft text-[#1ABCBD]">...</span>
              ) : null}
            </p>
          </div>
          {decompSource ? (
            <span
              className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                decompSource === "ai"
                  ? "bg-[#4DAA57]/15 text-[#95df9d]"
                  : "bg-[#E0BD3E]/15 text-[#f1d977]"
              }`}
              title={
                decompSource === "ai"
                  ? "Plan came from a real OpenAI API call."
                  : "Live API unavailable — using the built-in fallback decision."
              }
            >
              {decompSource === "ai" ? "real AI decision" : "fallback decision"}
            </span>
          ) : null}
        </div>

        {thinkingStep ? (
          <div className="mt-3 flex animate-fade-in items-center gap-2 rounded-lg border border-[#3A7CA5]/50 bg-[#0A0A0A] p-3 text-sm font-semibold text-[#b6e2f6] shadow-sm">
            <ThoughtIcon className="h-4 w-4 shrink-0 text-[#1ABCBD]" />
            {thinkingStep}
          </div>
        ) : null}

        {zones.some((zone) => zone.assignment) ? (
          <details
            open={presenterMode || undefined}
            className="mt-3 rounded-lg border border-[#474747] bg-[#0A0A0A] p-3"
          >
            <summary className="cursor-pointer text-sm font-bold text-zinc-200">
              Director decision: why each Dispatcher got this work
            </summary>
            <div className="mt-3 grid gap-2 md:grid-cols-3">
              {zones.map((zone) =>
                zone.assignment ? (
                  <div
                    key={zone.id}
                    className="rounded-lg border border-[#474747] bg-[#191919] p-2 text-xs text-zinc-300"
                  >
                    <p className="font-bold text-[#F7F7F7]">
                      Priority {zone.assignment.priority}: {zone.name}
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold">Work:</span>{" "}
                      {zone.assignment.workGroups.join(", ")}
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold">Load:</span>{" "}
                      {zone.assignment.workload} units
                    </p>
                    <p className="mt-1">{zone.assignment.rationale}</p>
                    <p className="mt-1 text-[#f1d977]">
                      {zone.assignment.escalationNotes}
                    </p>
                  </div>
                ) : null,
              )}
            </div>
          </details>
        ) : null}

        {finalReport ? (
          <div className="mt-3 animate-fade-in rounded-lg border border-[#4DAA57]/50 bg-[#4DAA57]/15 p-3">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#95df9d]">
              Final report to the human
            </p>
            <pre className="whitespace-pre-wrap font-sans text-sm text-[#d5f4d8]">
              {finalReport}
            </pre>
            {executiveAccepted ? (
              <p role="status" className="mt-3 text-sm font-semibold text-[#95df9d]">You accepted the cleanup.</p>
            ) : (
              <button
                type="button"
                onClick={() => setExecutiveAccepted(true)}
                className="mt-3 rounded-md border border-[#95df9d]/60 px-3 py-2 text-sm font-semibold text-[#d5f4d8] hover:bg-[#4DAA57]/20"
              >
                Accept as Executive
              </button>
            )}
          </div>
        ) : null}
      </div>

      {humanNeeded ? (
        <EscalationBanner message={humanNeeded.message} onDismiss={resolveHuman} />
      ) : null}

      <HouseMap
        zones={zones}
        phase={phase}
        humanNeeded={humanNeeded}
        onReady={handleReady}
        armedItem={armedItemId ? paletteItemById(armedItemId) ?? null : null}
        onDropItem={dropSpawnedItem}
      />

      {/* Room / Manager panels */}
      <div className="grid gap-4 lg:grid-cols-3">
        {zones.map((zone) => (
          <div
            key={zone.id}
            className="flex flex-col gap-3 rounded-lg border border-[#474747] bg-[#191919] p-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ManagerIcon className="h-6 w-6 shrink-0 text-[#E0BD3E]" />
                <div>
                  <p className="text-sm font-bold text-[#F7F7F7]">
                    {zone.name} · Dispatcher
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge zone={zone} />
                    {zone.managerPlanSource ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          zone.managerPlanSource === "ai"
                            ? "bg-[#4DAA57]/15 text-[#95df9d]"
                            : "bg-[#E0BD3E]/15 text-[#f1d977]"
                        }`}
                      >
                        {zone.managerPlanSource === "ai"
                          ? "Dispatcher AI"
                          : "Dispatcher fallback"}
                      </span>
                    ) : null}
                    {zone.playerAdded > 0 ? (
                      <span className="rounded-full bg-[#3A7CA5]/20 px-2 py-0.5 text-[11px] font-semibold text-[#8cc7e6]">
                        +{zone.playerAdded} player item
                        {zone.playerAdded === 1 ? "" : "s"}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              {presenterMode && showJam ? (
                <button
                  type="button"
                  onClick={() => triggerJam(zone.id)}
                  disabled={zone.status !== "working" || Boolean(humanNeeded)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DE2B31]/60 bg-[#DE2B31]/15 px-2 py-1 text-[11px] font-semibold text-[#ffb4b6] transition enabled:hover:bg-[#DE2B31]/25 disabled:opacity-40"
                  title="Force a stuck-item escalation for this room"
                >
                  <WarningIcon className="h-3.5 w-3.5" />
                  Jam
                </button>
              ) : null}
            </div>

            <div className="min-h-[44px] rounded-lg border border-[#474747]/70 bg-[#0A0A0A] p-2 text-[12px] leading-snug text-zinc-300">
              {zone.assignment ? (
                <span className="animate-fade-in">
                  <span className="font-semibold text-[#F7F7F7]">
                    Assigned work:
                  </span>{" "}
                  {presenterMode
                    ? zone.assignment.workGroups.join(", ")
                    : zone.instruction}
                </span>
              ) : zone.instruction ? (
                <span className="animate-fade-in">{zone.instruction}</span>
              ) : (
                <span className="italic text-zinc-500">
                  Awaiting the Director’s room plan…
                </span>
              )}
            </div>

            <div className="space-y-2">
              {zone.agents.map((agent) => (
                <AgentRow key={agent.id} agent={agent} />
              ))}
            </div>

            {presenterMode ? (
              <details className="rounded-lg border border-[#474747]/70 bg-[#0A0A0A] p-2">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-zinc-400">
                  Detailed activity log
                </summary>
                <ReportPanel
                  title="Dispatcher review log"
                  lines={zone.report}
                  emptyHint="No activity yet."
                  className="mt-2 h-36"
                />
              </details>
            ) : (
              <ReportPanel
                title="Dispatcher review log"
                lines={zone.report}
                emptyHint="No activity yet."
                className="h-36"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusBadge({ zone }: { zone: ZoneRuntime }) {
  const map: Record<ZoneRuntime["status"], { text: string; cls: string }> = {
    idle: { text: "Idle", cls: "bg-[#474747]/35 text-zinc-400" },
    working: { text: "Working", cls: "bg-[#3A7CA5]/20 text-[#8cc7e6]" },
    delivered: { text: "Reported", cls: "bg-[#4DAA57]/20 text-[#95df9d]" },
  };
  const s = map[zone.status];
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}
    >
      {s.text}
    </span>
  );
}

function ItemPalette({
  selectedId,
  hint,
  disabled,
  onSelect,
}: {
  selectedId: PaletteItemId | null;
  hint: string;
  disabled: boolean;
  onSelect: (id: PaletteItemId) => void;
}) {
  return (
    <div className="rounded-lg border border-[#474747] bg-[#191919] p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#1ABCBD]">
            Drop one item
          </p>
          <p className="text-sm text-zinc-300">
            {disabled
              ? "Start the swarm first, then drop items while Agents are working."
              : "Pick an object once, then click anywhere in the house as many times as you want."}
          </p>
        </div>
        <p className="text-xs text-zinc-500">{hint}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Item palette">
        {PALETTE_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            disabled={disabled}
            aria-pressed={selectedId === item.id}
            className={`flex h-14 min-w-[76px] items-center justify-center gap-2 rounded-md border px-2 text-xs font-semibold transition ${
              selectedId === item.id
                ? "border-[#1ABCBD] bg-[#3A7CA5]/30 text-[#F7F7F7] ring-2 ring-[#1ABCBD]/30"
                : disabled
                  ? "cursor-not-allowed border-[#474747] bg-[#0A0A0A] text-zinc-600 opacity-60"
                  : "border-[#474747] bg-[#0A0A0A] text-zinc-300 hover:border-[#3A7CA5]"
            }`}
          >
            <ItemSprite item={item.item as ItemKind} size={24} />
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function RoomBox({ def }: { def: RoomDef }) {
  const { x, y, w, h } = def.rect;
  const gapV = 8; // doorway height (% of canvas) for left/right doors
  const wallStyleH = {
    backgroundColor: WALL,
    backgroundImage: seamH,
    boxShadow: "inset 0 0 0 1px rgba(40,38,34,0.35)",
  };
  const wallStyleV = {
    backgroundColor: WALL,
    backgroundImage: seamV,
    boxShadow: "inset 0 0 0 1px rgba(40,38,34,0.35)",
  };
  const segH = (h - gapV) / 2;

  return (
    <>
      {/* tint */}
      <div
        className="absolute z-0"
        style={{
          left: `${x}%`,
          top: `${y}%`,
          width: `${w}%`,
          height: `${h}%`,
          backgroundColor: def.tint,
        }}
        aria-hidden
      />
      {/* top + bottom */}
      <div className="absolute z-[1]" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: 6, ...wallStyleH }} aria-hidden />
      <div className="absolute z-[1]" style={{ left: `${x}%`, top: `${y + h}%`, width: `${w}%`, height: 6, transform: "translateY(-6px)", ...wallStyleH }} aria-hidden />
      {/* left wall (or split for a left door) */}
      {def.door === "left" ? (
        <>
          <div className="absolute z-[1]" style={{ left: `${x}%`, top: `${y}%`, width: 6, height: `${segH}%`, ...wallStyleV }} aria-hidden />
          <div className="absolute z-[1]" style={{ left: `${x}%`, top: `${y + segH + gapV}%`, width: 6, height: `${segH}%`, ...wallStyleV }} aria-hidden />
        </>
      ) : (
        <div className="absolute z-[1]" style={{ left: `${x}%`, top: `${y}%`, width: 6, height: `${h}%`, ...wallStyleV }} aria-hidden />
      )}
      {/* right wall (or split for a right door) */}
      {def.door === "right" ? (
        <>
          <div className="absolute z-[1]" style={{ left: `${x + w}%`, top: `${y}%`, width: 6, height: `${segH}%`, transform: "translateX(-6px)", ...wallStyleV }} aria-hidden />
          <div className="absolute z-[1]" style={{ left: `${x + w}%`, top: `${y + segH + gapV}%`, width: 6, height: `${segH}%`, transform: "translateX(-6px)", ...wallStyleV }} aria-hidden />
        </>
      ) : (
        <div className="absolute z-[1]" style={{ left: `${x + w}%`, top: `${y}%`, width: 6, height: `${h}%`, transform: "translateX(-6px)", ...wallStyleV }} aria-hidden />
      )}
    </>
  );
}

function HouseMap({
  zones,
  phase,
  humanNeeded,
  onReady,
  armedItem,
  onDropItem,
}: {
  zones: ZoneRuntime[];
  phase: Phase;
  humanNeeded: { zoneId: string; message: string } | null;
  onReady: (engine: SpriteEngine) => void;
  armedItem: PaletteItemRule | null;
  onDropItem: (itemId: PaletteItemId, x: number, y: number) => void;
}) {
  const hasStarted = phase !== "idle";
  const livingRoom = ROOMS.LIVING.rect;
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);

  const pointerPoint = (event: {
    currentTarget: HTMLDivElement;
    clientX: number;
    clientY: number;
  }) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
        <span>Top-down house view</span>
        <span>Report paths: Implementor → Dispatcher → Director → Executive</span>
        {armedItem ? (
          <button
            type="button"
            onClick={() => onDropItem(armedItem.id, livingRoom.x + livingRoom.w / 2, livingRoom.y + livingRoom.h / 2)}
            className="rounded border border-[#3A7CA5]/60 px-2 py-1 text-[#b6e2f6] hover:bg-[#3A7CA5]/25 focus-visible:ring-2 focus-visible:ring-[#1ABCBD]"
          >
            Drop selected item in living room
          </button>
        ) : null}
      </div>
      <div
        aria-label="Top-down swarm facility"
        className="relative aspect-[16/9] w-full overflow-hidden rounded-lg shadow-xl ring-2 ring-[#241f18]"
        onPointerMove={(event) => setHoverPoint(pointerPoint(event))}
        onPointerLeave={() => setHoverPoint(null)}
        onClick={(event) => {
          if (!armedItem) return;
          const point = pointerPoint(event);
          onDropItem(armedItem.id, point.x, point.y);
        }}
        style={{
          cursor: armedItem ? "none" : undefined,
          backgroundColor: FLOOR,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(74,48,22,0.16) 0 2px, transparent 2px 44px), repeating-linear-gradient(90deg, rgba(74,48,22,0.07) 0 1px, transparent 1px 132px)",
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{ boxShadow: "inset 0 0 70px rgba(40,24,8,0.35)" }}
          aria-hidden
        />

        {/* Boss office (hub) box across the top, door to the hallway */}
        <div
          className="absolute z-0"
          style={{ left: "4%", top: "4%", width: "92%", height: "11%", backgroundColor: "rgba(150,140,205,0.16)" }}
          aria-hidden
        />
        <div className="absolute z-[1]" style={{ left: "4%", top: "4%", width: "92%", height: 6, backgroundColor: WALL, backgroundImage: seamH }} aria-hidden />
        <div className="absolute z-[1]" style={{ left: "4%", top: "4%", width: 6, height: "11%", backgroundColor: WALL, backgroundImage: seamV }} aria-hidden />
        <div className="absolute z-[1]" style={{ left: "96%", top: "4%", width: 6, height: "11%", transform: "translateX(-6px)", backgroundColor: WALL, backgroundImage: seamV }} aria-hidden />
        {/* hub bottom wall split for the hallway doorway */}
        <div className="absolute z-[1]" style={{ left: "4%", top: "15%", width: "41%", height: 6, transform: "translateY(-6px)", backgroundColor: WALL, backgroundImage: seamH }} aria-hidden />
        <div className="absolute z-[1]" style={{ left: "55%", top: "15%", width: "41%", height: 6, transform: "translateY(-6px)", backgroundColor: WALL, backgroundImage: seamH }} aria-hidden />

        {/* Rooms */}
        {Object.values(ROOMS).map((def) => (
          <RoomBox key={def.id} def={def} />
        ))}

        {/* outer bottom wall split for the door to "outside" */}
        <div className="absolute z-[1]" style={{ left: "4%", top: "90%", width: "42%", height: 6, transform: "translateY(-6px)", backgroundColor: WALL, backgroundImage: seamH }} aria-hidden />
        <div className="absolute z-[1]" style={{ left: "54%", top: "90%", width: "42%", height: 6, transform: "translateY(-6px)", backgroundColor: WALL, backgroundImage: seamH }} aria-hidden />

        {/* Sprite layer: furniture, clutter piles, Boss/Managers/Agents, and
            report paths are all drawn on the canvas by the SpriteEngine. */}
        <SpriteRenderer onReady={onReady} ariaLabel="Top-down swarm facility sprites" />

        {/* ---- Boss hub label + human exit marker ---- */}
        <div
          className="absolute left-1/2 top-[5%] z-30 -translate-x-1/2 rounded bg-black/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
          aria-hidden
        >
          Director office
        </div>
        <Marker x={62} y={9} tone="rose" label="Human exit" active={!!humanNeeded} />

        {/* ---- Outside trash label ---- */}
        <div
          className="absolute top-[91.5%] z-30 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm"
          style={{ left: "7%" }}
          aria-hidden
        >
          Outside
        </div>

        {/* ---- Room name labels (the furniture itself is on the canvas) ---- */}
        {Object.values(ROOMS).map((def) => (
          <div
            key={`room-${def.id}`}
            className="absolute z-30 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm"
            style={{ left: `${def.label.x}%`, top: `${def.label.y}%` }}
            aria-hidden
          >
            {def.name}
          </div>
        ))}

        {/* ---- Per-room "needs human" markers ---- */}
        {zones.map((zone) =>
          zone.neededHuman ? (
            <Marker
              key={zone.id}
              x={ROOMS[zone.id].manager!.x}
              y={ROOMS[zone.id].manager!.y - 6}
              tone="rose"
              label="Needs human"
              active
            />
          ) : null,
        )}

        <div className="absolute left-3 top-3 z-40 rounded bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow">
          {hasStarted ? "Swarm tidying the house" : "Waiting for a house instruction"}
        </div>

        {armedItem && hoverPoint ? (
          <div
            className="pointer-events-none absolute z-[60] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 p-1 shadow-lg ring-2 ring-[#1ABCBD]"
            style={{ left: `${hoverPoint.x}%`, top: `${hoverPoint.y}%` }}
            aria-hidden
          >
            <ItemSprite item={armedItem.item as ItemKind} size={28} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function AgentRow({ agent }: { agent: AgentRuntime }) {
  const pct = agent.total === 0 ? 100 : (agent.cleared / agent.total) * 100;
  const stateLabel: Record<AgentState, string> = {
    idle: "idle",
    walking: "moving",
    working: "working",
    done: "done",
  };
  return (
    <div className="flex items-center gap-2 rounded-lg border border-[#474747] bg-[#0A0A0A] px-2 py-1.5">
      <AgentIcon
        className={`h-5 w-5 shrink-0 text-[#4DAA57] ${
          agent.state === "walking"
            ? "animate-bob"
            : agent.state === "working"
              ? "animate-pulse-soft"
              : ""
        }`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-300">
          <span>{agent.name}</span>
          <span className="text-zinc-500">
            {agent.cleared}/{agent.total} · {stateLabel[agent.state]}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#474747]">
          <div
            className="h-full rounded-full bg-[#3A7CA5] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      {agent.carrying ? (
        <span aria-hidden>
          <ItemSprite item={agent.carrying} size={18} tint={agent.carryingTint} />
        </span>
      ) : null}
    </div>
  );
}

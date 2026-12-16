import { z } from 'zod';
import { parseLocalIso } from './isoTime';

export const ARMS = ['infantry', 'cavalry', 'artillery'] as const;
export const CONFIDENCES = ['documented', 'reconstructed', 'estimated'] as const;
export const UNIT_STATES = [
  'forming-up',
  'marching',
  'holding',
  'engaged',
  'melee',
  'wavering',
  'routed',
  'rallying',
  'surrendered',
] as const;
export const FORMATIONS = ['line', 'column', 'square', 'open-order', 'garrison', 'battery'] as const;

export const ArmSchema = z.enum(ARMS);
export const ConfidenceSchema = z.enum(CONFIDENCES);
export const UnitStateSchema = z.enum(UNIT_STATES);
export const FormationSchema = z.enum(FORMATIONS);

export type Arm = z.infer<typeof ArmSchema>;
export type Confidence = z.infer<typeof ConfidenceSchema>;
export type UnitState = z.infer<typeof UnitStateSchema>;
export type Formation = z.infer<typeof FormationSchema>;

const ISO_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/** Timezone-naive ISO local date-time, e.g. "1815-06-18T11:00". */
export const IsoLocalSchema = z.string().refine(
  (v) => {
    if (!ISO_LOCAL_RE.test(v)) return false;
    try {
      parseLocalIso(v);
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Expected ISO local date-time like 1815-06-18T11:00' },
);

export const Vec2 = z.tuple([z.number(), z.number()]);

export const SourceSchema = z.object({
  id: z.string().min(1),
  citation: z.string().min(1),
  url: z.string().optional(),
});
export type Source = z.infer<typeof SourceSchema>;

export const BattleMetaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  date: z.string(),
  belligerents: z.array(z.object({ id: z.string().min(1), name: z.string(), colour: z.string() })),
  /** ISO local time */
  start: IsoLocalSchema,
  end: IsoLocalSchema,
  /** Active periods; nights are gaps between segments. */
  segments: z.array(z.object({ start: IsoLocalSchema, end: IsoLocalSchema })).min(1),
  extent: z.object({
    widthM: z.number().positive(),
    heightM: z.number().positive(),
    utmZone: z.number().int(),
    originLatLon: Vec2,
  }),
  outcome: z.string(),
  sources: z.array(SourceSchema),
});
export type BattleMeta = z.infer<typeof BattleMetaSchema>;

export interface OobNode {
  id: string;
  name: string;
  commander?: string;
  nation: string;
  side: string;
  arm: Arm;
  uniform: string;
  men: number;
  guns?: number;
  sourceRefs: string[];
  children?: OobNode[];
}

export const OobNodeSchema: z.ZodType<OobNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    name: z.string(),
    commander: z.string().optional(),
    nation: z.string(),
    side: z.string(),
    arm: ArmSchema,
    uniform: z.string(),
    men: z.number().int().nonnegative(),
    guns: z.number().int().nonnegative().optional(),
    sourceRefs: z.array(z.string()),
    children: z.array(OobNodeSchema).optional(),
  }),
);

export const KeyframeSchema = z
  .object({
    t: IsoLocalSchema,
    pos: Vec2,
    /** degrees, 0 = north, clockwise */
    facing: z.number(),
    formation: FormationSchema,
    state: UnitStateSchema,
    men: z.number().int().nonnegative(),
    morale: z.number().min(0).max(100),
    /** path from the previous keyframe */
    waypoints: z.array(Vec2).optional(),
    meleeWith: z.array(z.string()).optional(),
    note: z.string().optional(),
    confidence: ConfidenceSchema,
    sourceRefs: z.array(z.string()).min(1),
  })
  .superRefine((kf, ctx) => {
    if (kf.meleeWith && kf.meleeWith.length > 0 && kf.state !== 'melee') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['meleeWith'],
        message: "meleeWith is only allowed when state is 'melee'",
      });
    }
  });
export type Keyframe = z.infer<typeof KeyframeSchema>;

export const TracksSchema = z.record(z.string(), z.array(KeyframeSchema));
export type Tracks = z.infer<typeof TracksSchema>;

export const EventSchema = z.object({
  t: IsoLocalSchema,
  text: z.string(),
  units: z.array(z.string()),
  confidence: ConfidenceSchema,
  sourceRefs: z.array(z.string()).min(1),
});
export type BattleEvent = z.infer<typeof EventSchema>;

export const HqKeyframeSchema = z.object({
  t: IsoLocalSchema,
  pos: Vec2,
  note: z.string().optional(),
  confidence: ConfidenceSchema,
  sourceRefs: z.array(z.string()).min(1),
});
export type HqKeyframe = z.infer<typeof HqKeyframeSchema>;

export const CommanderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** key into GENERALS (src/render/generalArt.ts) */
  art: z.string().min(1),
  side: z.string().min(1),
  rank: z.enum(['army', 'wing']),
  /** OOB id this commander leads */
  commands: z.string().optional(),
  /**
   * With `commands`: before the first keyframe the commander is drawn as the automatic HQ of that corps (riding with
   * its troops), and the keyframes take over from then on. For a commander whose sourced moves are only a part of the
   * battle (Poniatowski and Macdonald at the Elster on 19 October 1813).
   */
  fromCorps: z.boolean().optional(),
  /** last moment the commander is on the field */
  until: IsoLocalSchema.optional(),
  keyframes: z.array(HqKeyframeSchema).min(1),
});
export type Commander = z.infer<typeof CommanderSchema>;

export const BattleDataSchema = z.object({
  meta: BattleMetaSchema,
  oob: z.array(OobNodeSchema),
  tracks: TracksSchema,
  events: z.array(EventSchema),
  hq: z.array(CommanderSchema).default([]),
});
/**
 * Parsed battle. `hq` is optional in the type so hand-built BattleData (generators, tests) need not list
 * commanders; parsing always fills it with [] when hq.json is absent. Read it as `data.hq ?? []`.
 */
export type BattleData = Omit<z.infer<typeof BattleDataSchema>, 'hq'> & { hq?: Commander[] };

/** Loader output: `hq` is always present. */
export type ParsedBattle = z.infer<typeof BattleDataSchema>;

import { z } from 'zod';
import { CANON_STATUSES } from '@/lib/canon/protocol';

export const CanonStatusSchema = z.enum(CANON_STATUSES);

export const ENTITY_TYPES = [
  'region',
  'settlement',
  'faction',
  'character',
  'race',
  'religion',
  'session',
  'artifact',
  'lore_topic',
] as const;

export const EntityTypeSchema = z.enum(ENTITY_TYPES);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const ALIGNMENT_COLOR_KEYS = [
  'vermelho',
  'azul',
  'amarelo',
  'verde',
  'neutro',
] as const;

export const AlignmentColorKeySchema = z.enum(ALIGNMENT_COLOR_KEYS);
export type AlignmentColorKey = z.infer<typeof AlignmentColorKeySchema>;

export const DATE_PRECISIONS = [
  'FULL',
  'CIVIL',
  'YEAR_ONLY',
  'ERA_ONLY',
  'UNDATED',
] as const;

export const DatePrecisionSchema = z.enum(DATE_PRECISIONS);
export type DatePrecision = z.infer<typeof DatePrecisionSchema>;

export const QUESTION_STATUSES = [
  'EM_ABERTO',
  'PARCIAL',
  'RESPONDIDA',
] as const;

export const QuestionStatusSchema = z.enum(QUESTION_STATUSES);
export type QuestionStatus = z.infer<typeof QuestionStatusSchema>;

export const CanonConflictSeveritySchema = z.enum(['WARNING', 'CONFLICT']);

export const EntityUpsertSchema = z.object({
  existingEntityId: z.string().nullable().optional(),
  type: EntityTypeSchema,
  name: z.string().trim().min(1),
  aliases: z.array(z.string().trim()).optional(),
  summary: z.string(),
  hubNoteMd: z.string(),
  canonStatus: CanonStatusSchema,
  isSecret: z.boolean(),
  archiveReason: z.string().nullable().optional(),
});

export const EraStateExtractionSchema = z.object({
  entityName: z.string().trim().min(1),
  eraCode: z.string().trim().min(1),
  yearFrom: z.number().int().nullable().optional(),
  yearTo: z.number().int().nullable().optional(),
  monthIndex: z.number().int().min(1).max(13).nullable().optional(),
  day: z.number().int().min(1).max(30).nullable().optional(),
  sequenceOrder: z.number().int().default(0),
  milestoneTitle: z.string().nullable().optional(),
  controllingFactionName: z.string().nullable().optional(),
  alignmentColorKey: AlignmentColorKeySchema,
  statusLabel: z.string().trim().min(1),
  notes: z.string().nullable().optional(),
  canonStatus: CanonStatusSchema,
});

export const RelationExtractionSchema = z.object({
  fromName: z.string().trim().min(1),
  toName: z.string().trim().min(1),
  relationType: z.string().trim().min(1),
  canonStatus: CanonStatusSchema,
  isSecret: z.boolean(),
});

export const TimelineEventExtractionSchema = z.object({
  eraCode: z.string().trim().min(1),
  year: z.number().int().nullable().optional(),
  monthIndex: z.number().int().min(1).max(13).nullable().optional(),
  day: z.number().int().min(1).max(30).nullable().optional(),
  sequenceOrder: z.number().int().default(0),
  datePrecision: DatePrecisionSchema,
  title: z.string().trim().min(1),
  description: z.string(),
  canonStatus: CanonStatusSchema,
  isSecret: z.boolean(),
  linkedEntityNames: z.array(z.string().trim()),
});

export const QuestionUpdateExtractionSchema = z.object({
  questionId: z.string().nullable().optional(),
  codeOrHint: z.string().trim().min(1),
  newStatus: QuestionStatusSchema,
  answerSummary: z.string(),
});

export const CanonConflictSchema = z.object({
  severity: CanonConflictSeveritySchema,
  entityName: z.string().trim().min(1),
  existingCanonStatus: CanonStatusSchema,
  message: z.string().trim().min(1),
});

export const DocWriteProposalSchema = z.object({
  targetDocBindingId: z.string().trim().min(1),
  entryTitle: z.string().trim().min(1),
  canonStatus: CanonStatusSchema,
  bodyMarkdown: z.string(),
});

export const ExtractionResultSchema = z.object({
  summary: z.string().trim().min(1),
  entitiesToUpsert: z.array(EntityUpsertSchema),
  eraStates: z.array(EraStateExtractionSchema),
  relations: z.array(RelationExtractionSchema),
  timelineEvents: z.array(TimelineEventExtractionSchema),
  questionUpdates: z.array(QuestionUpdateExtractionSchema),
  canonConflicts: z.array(CanonConflictSchema),
  docWrites: z.array(DocWriteProposalSchema),
});

export type EntityUpsertInput = z.infer<typeof EntityUpsertSchema>;
export type EraStateExtractionInput = z.infer<typeof EraStateExtractionSchema>;
export type RelationExtractionInput = z.infer<typeof RelationExtractionSchema>;
export type TimelineEventExtractionInput = z.infer<
  typeof TimelineEventExtractionSchema
>;
export type QuestionUpdateExtractionInput = z.infer<
  typeof QuestionUpdateExtractionSchema
>;
export type CanonConflict = z.infer<typeof CanonConflictSchema>;
export type DocWriteProposal = z.infer<typeof DocWriteProposalSchema>;
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

export interface SyncProposalDocWriteRecord {
  id: string;
  proposalId: string;
  targetDocId: string;
  targetTabTitle: string;
  hubEntryUuid: string;
  proposedDocAppendMd: string;
  applyStatus: 'PENDING' | 'APPLIED' | 'FAILED';
  docRevisionAfter: string | null;
  errorMessage: string | null;
}

export interface SyncProposalWithWrites {
  id: string;
  worldId: string;
  origin: 'HUB_INPUT' | 'GOOGLE_DOC_DIFF' | 'QUESTION_RESOLUTION';
  rawInput: string;
  proposedMutations: ExtractionResult;
  canonConflicts: CanonConflict[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  resolvedAt: string | null;
  docWrites: SyncProposalDocWriteRecord[];
}

export interface GoogleDocDiffRawInput {
  type: 'GOOGLE_DOC_DIFF';
  docBindingId: string;
  googleDocId: string;
  docTitle: string;
  revisionId: string | null;
  modifiedTime: string | null;
  newHash: string;
  newAba1Text: string;
  summaryPatch: string;
  removedLines: string[];
  addedLines: string[];
  manualHubNotes?: string;
}

const nullableString = {
  anyOf: [{ type: 'string' }, { type: 'null' }],
};

const nullableInteger = {
  anyOf: [{ type: 'integer' }, { type: 'null' }],
};

/**
 * Gemini-compatible JSON Schema matching ExtractionResultSchema for structured outputs.
 */
export const EXTRACTION_RESULT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'summary',
    'entitiesToUpsert',
    'eraStates',
    'relations',
    'timelineEvents',
    'questionUpdates',
    'canonConflicts',
    'docWrites',
  ],
  properties: {
    summary: { type: 'string' },
    entitiesToUpsert: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'type',
          'name',
          'summary',
          'hubNoteMd',
          'canonStatus',
          'isSecret',
        ],
        properties: {
          existingEntityId: nullableString,
          type: { type: 'string', enum: [...ENTITY_TYPES] },
          name: { type: 'string' },
          aliases: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          hubNoteMd: { type: 'string' },
          canonStatus: { type: 'string', enum: [...CANON_STATUSES] },
          isSecret: { type: 'boolean' },
          archiveReason: nullableString,
        },
      },
    },
    eraStates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'entityName',
          'eraCode',
          'sequenceOrder',
          'alignmentColorKey',
          'statusLabel',
          'canonStatus',
        ],
        properties: {
          entityName: { type: 'string' },
          eraCode: { type: 'string' },
          yearFrom: nullableInteger,
          yearTo: nullableInteger,
          monthIndex: nullableInteger,
          day: nullableInteger,
          sequenceOrder: { type: 'integer' },
          milestoneTitle: nullableString,
          controllingFactionName: nullableString,
          alignmentColorKey: { type: 'string', enum: [...ALIGNMENT_COLOR_KEYS] },
          statusLabel: { type: 'string' },
          notes: nullableString,
          canonStatus: { type: 'string', enum: [...CANON_STATUSES] },
        },
      },
    },
    relations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'fromName',
          'toName',
          'relationType',
          'canonStatus',
          'isSecret',
        ],
        properties: {
          fromName: { type: 'string' },
          toName: { type: 'string' },
          relationType: { type: 'string' },
          canonStatus: { type: 'string', enum: [...CANON_STATUSES] },
          isSecret: { type: 'boolean' },
        },
      },
    },
    timelineEvents: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'eraCode',
          'sequenceOrder',
          'datePrecision',
          'title',
          'description',
          'canonStatus',
          'isSecret',
          'linkedEntityNames',
        ],
        properties: {
          eraCode: { type: 'string' },
          year: nullableInteger,
          monthIndex: nullableInteger,
          day: nullableInteger,
          sequenceOrder: { type: 'integer' },
          datePrecision: { type: 'string', enum: [...DATE_PRECISIONS] },
          title: { type: 'string' },
          description: { type: 'string' },
          canonStatus: { type: 'string', enum: [...CANON_STATUSES] },
          isSecret: { type: 'boolean' },
          linkedEntityNames: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    questionUpdates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['codeOrHint', 'newStatus', 'answerSummary'],
        properties: {
          questionId: nullableString,
          codeOrHint: { type: 'string' },
          newStatus: { type: 'string', enum: [...QUESTION_STATUSES] },
          answerSummary: { type: 'string' },
        },
      },
    },
    canonConflicts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'severity',
          'entityName',
          'existingCanonStatus',
          'message',
        ],
        properties: {
          severity: { type: 'string', enum: ['WARNING', 'CONFLICT'] },
          entityName: { type: 'string' },
          existingCanonStatus: { type: 'string', enum: [...CANON_STATUSES] },
          message: { type: 'string' },
        },
      },
    },
    docWrites: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'targetDocBindingId',
          'entryTitle',
          'canonStatus',
          'bodyMarkdown',
        ],
        properties: {
          targetDocBindingId: { type: 'string' },
          entryTitle: { type: 'string' },
          canonStatus: { type: 'string', enum: [...CANON_STATUSES] },
          bodyMarkdown: { type: 'string' },
        },
      },
    },
  },
} as const;

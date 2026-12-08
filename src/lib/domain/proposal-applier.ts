import { randomUUID } from 'node:crypto';
import { eq, and, asc, ne } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import {
  calendarSystems,
  eras,
  entities,
  entitySources,
  entityEraStates,
  entityRelations,
  maps,
  mapMarkers,
  timelineEvents,
  openQuestions,
  docBindings,
  syncProposals,
  syncProposalDocWrites,
  syncAuditLog,
} from '@/db/schema';
import { ALBERON_GARIAN_CALENDAR } from '@/lib/calendar/alberon-preset';
import {
  formatWorldDate,
  type CalendarSystemConfig,
} from '@/lib/calendar/garian';
import type { DocsSyncAdapter } from '@/lib/docs-sync/types';
import {
  normalizeEntityLookupKey,
  safeJsonParse,
  slugifyEntityName,
} from '@/lib/ai/extractor';
import {
  ExtractionResultSchema,
  type ExtractionResult,
  type GoogleDocDiffRawInput,
} from '@/lib/ai/schemas';

export class ProposalNotFoundError extends Error {
  constructor(proposalId: string) {
    super(`Sync proposal not found: ${proposalId}`);
    this.name = 'ProposalNotFoundError';
  }
}

export class ProposalAlreadyResolvedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProposalAlreadyResolvedError';
  }
}

export interface ApplyProposalParams {
  db: AppDatabase;
  worldId: string;
  proposalId: string;
  docsAdapter: DocsSyncAdapter;
  editedMutations?: ExtractionResult;
  editedDocWrites?: Array<{ id: string; proposedDocAppendMd: string }>;
}

export interface DocWriteApplyResult {
  writeId: string;
  targetDocId: string;
  applyStatus: 'PENDING' | 'APPLIED' | 'FAILED';
  docRevisionAfter?: string | null;
  errorMessage?: string | null;
}

export interface ApplyProposalResult {
  proposalStatus: 'APPROVED' | 'PARTIAL_FAILED';
  docResults: DocWriteApplyResult[];
  updatedAtlasNeeded: boolean;
}

interface AuditResultsPayload {
  dbMutationsApplied?: boolean;
  entityIds?: string[];
  updatedAtlasNeeded?: boolean;
  appliedHubEntryUuids?: string[];
  docResults?: DocWriteApplyResult[];
}

function normalizeEraKey(code: string): string {
  return code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function parseGoogleDocDiffRawInput(
  rawInput: string
): GoogleDocDiffRawInput | null {
  const parsed = safeJsonParse<Partial<GoogleDocDiffRawInput> | null>(
    rawInput,
    null
  );
  if (
    parsed &&
    parsed.type === 'GOOGLE_DOC_DIFF' &&
    typeof parsed.docBindingId === 'string' &&
    typeof parsed.newHash === 'string' &&
    typeof parsed.newAba1Text === 'string'
  ) {
    return parsed as GoogleDocDiffRawInput;
  }
  return null;
}

function normalizeQuestionCode(codeOrHint: string): string {
  return codeOrHint.trim().replace(/^#/, '').toLowerCase();
}

/**
 * Applies a confirmed sync_proposal idempotently:
 * 1. Runs DB mutations once inside a transaction (tracked via sync_audit_log.dbMutationsApplied).
 * 2. Iterates only sync_proposal_doc_writes rows where applyStatus !== 'APPLIED',
 *    ensuring Registros do Hub exists and appending each [HUB-ENTRY:...] block.
 * 3. Preserves APPLIED rows on partial failure so retries never duplicate earlier Docs or DB rows.
 */
export async function applyProposal(
  params: ApplyProposalParams
): Promise<ApplyProposalResult> {
  const { db, worldId, proposalId, docsAdapter, editedMutations, editedDocWrites } =
    params;

  const [proposal] = await db
    .select()
    .from(syncProposals)
    .where(
      and(eq(syncProposals.id, proposalId), eq(syncProposals.worldId, worldId))
    )
    .limit(1);

  if (!proposal) {
    throw new ProposalNotFoundError(proposalId);
  }

  let docWrites = await db
    .select()
    .from(syncProposalDocWrites)
    .where(eq(syncProposalDocWrites.proposalId, proposalId));

  if (proposal.status === 'REJECTED') {
    throw new ProposalAlreadyResolvedError(
      `Proposal ${proposalId} has already been rejected.`
    );
  }

  if (
    proposal.status === 'APPROVED' &&
    docWrites.every((w) => w.applyStatus === 'APPLIED')
  ) {
    throw new ProposalAlreadyResolvedError(
      `Proposal ${proposalId} has already been approved and applied.`
    );
  }

  const existingAudits = await db
    .select()
    .from(syncAuditLog)
    .where(
      and(
        eq(syncAuditLog.worldId, worldId),
        eq(syncAuditLog.proposalId, proposalId)
      )
    );

  const existingAudit = existingAudits[0] ?? null;
  const existingAuditPayload = existingAudit
    ? safeJsonParse<AuditResultsPayload>(existingAudit.resultsJson, {})
    : {};
  const dbMutationsAlreadyApplied = Boolean(
    existingAuditPayload.dbMutationsApplied
  );

  if (editedDocWrites && editedDocWrites.length > 0) {
    for (const override of editedDocWrites) {
      await db
        .update(syncProposalDocWrites)
        .set({ proposedDocAppendMd: override.proposedDocAppendMd })
        .where(
          and(
            eq(syncProposalDocWrites.id, override.id),
            eq(syncProposalDocWrites.proposalId, proposalId),
            ne(syncProposalDocWrites.applyStatus, 'APPLIED')
          )
        );
    }
    docWrites = await db
      .select()
      .from(syncProposalDocWrites)
      .where(eq(syncProposalDocWrites.proposalId, proposalId));
  }

  const now = new Date().toISOString();
  let mutations: ExtractionResult = editedMutations
    ? ExtractionResultSchema.parse(editedMutations)
    : ExtractionResultSchema.parse(
        JSON.parse(proposal.proposedMutationsJson)
      );

  let appliedEntityIds: string[] = existingAuditPayload.entityIds ?? [];
  let updatedAtlasNeeded = Boolean(existingAuditPayload.updatedAtlasNeeded);
  let auditId = existingAudit?.id ?? randomUUID();

  if (!dbMutationsAlreadyApplied) {
    if (editedMutations) {
      await db
        .update(syncProposals)
        .set({
          proposedMutationsJson: JSON.stringify(mutations),
          canonConflictsJson: JSON.stringify(mutations.canonConflicts),
        })
        .where(eq(syncProposals.id, proposalId));
    }

    const txOutcome = await db.transaction(async (tx) => {
      const [
        worldEras,
        worldCalendarRows,
        existingEntities,
        worldMaps,
        worldQuestions,
      ] = await Promise.all([
        tx
          .select()
          .from(eras)
          .where(eq(eras.worldId, worldId))
          .orderBy(asc(eras.sortOrder)),
        tx
          .select()
          .from(calendarSystems)
          .where(eq(calendarSystems.worldId, worldId))
          .limit(1),
        tx.select().from(entities).where(eq(entities.worldId, worldId)),
        tx.select().from(maps).where(eq(maps.worldId, worldId)),
        tx
          .select()
          .from(openQuestions)
          .where(eq(openQuestions.worldId, worldId)),
      ]);

      const calendarConfig: CalendarSystemConfig = worldCalendarRows[0]
        ? {
            name: worldCalendarRows[0].name,
            months: safeJsonParse(
              worldCalendarRows[0].monthsJson,
              ALBERON_GARIAN_CALENDAR.months
            ),
            weekdays: safeJsonParse(
              worldCalendarRows[0].weekdaysJson,
              ALBERON_GARIAN_CALENDAR.weekdays
            ),
            intercalaryDays: safeJsonParse(
              worldCalendarRows[0].intercalaryDaysJson,
              ALBERON_GARIAN_CALENDAR.intercalaryDays
            ),
            leapRule: safeJsonParse(
              worldCalendarRows[0].leapRuleJson,
              ALBERON_GARIAN_CALENDAR.leapRule
            ),
          }
        : ALBERON_GARIAN_CALENDAR;

      const eraByKey = new Map<string, (typeof worldEras)[number]>();
      for (const era of worldEras) {
        eraByKey.set(normalizeEraKey(era.code), era);
      }

      const entityById = new Map(existingEntities.map((e) => [e.id, e]));
      const entityIdByKey = new Map<string, string>();
      const usedSlugs = new Set(existingEntities.map((e) => e.slug));

      for (const entity of existingEntities) {
        entityIdByKey.set(normalizeEntityLookupKey(entity.name), entity.id);
        const aliases = safeJsonParse<string[]>(entity.aliasesJson, []);
        for (const alias of aliases) {
          const key = normalizeEntityLookupKey(alias);
          if (key && !entityIdByKey.has(key)) {
            entityIdByKey.set(key, entity.id);
          }
        }
      }

      const primaryMap =
        worldMaps.find((m) => m.kind === 'continent') ??
        worldMaps.find((m) => m.kind === 'region') ??
        worldMaps[0] ??
        null;

      const touchedEntityIds: string[] = [];
      let atlasTouched = false;

      // 1. Entities upsert (never silently delete on archiveReason)
      for (const item of mutations.entitiesToUpsert) {
        let matched =
          item.existingEntityId && entityById.has(item.existingEntityId)
            ? entityById.get(item.existingEntityId)
            : undefined;

        if (!matched) {
          const byNameId = entityIdByKey.get(normalizeEntityLookupKey(item.name));
          if (byNameId) {
            matched = entityById.get(byNameId);
          }
        }

        if (!matched && item.aliases) {
          for (const alias of item.aliases) {
            const byAliasId = entityIdByKey.get(normalizeEntityLookupKey(alias));
            if (byAliasId) {
              matched = entityById.get(byAliasId);
              if (matched) break;
            }
          }
        }

        if (matched) {
          const existingAliases = safeJsonParse<string[]>(
            matched.aliasesJson,
            []
          );
          const mergedAliases = Array.from(
            new Set([...existingAliases, ...(item.aliases ?? [])])
          );

          let nextHubNotes = matched.hubNotesMd;
          const noteToAdd = item.archiveReason?.trim()
            ? `> [ARQUIVADO / REMOVIDO NA ABA 1]: ${item.archiveReason.trim()}`
            : item.hubNoteMd.trim();

          if (noteToAdd && !nextHubNotes.includes(noteToAdd)) {
            nextHubNotes = nextHubNotes.trim()
              ? `${nextHubNotes.trim()}\n\n${noteToAdd}`
              : noteToAdd;
          }

          const nextSummary = item.summary.trim() || matched.summary;
          const nextIsSecret = item.isSecret ? 1 : matched.isSecret;

          await tx
            .update(entities)
            .set({
              aliasesJson: JSON.stringify(mergedAliases),
              summary: nextSummary,
              hubNotesMd: nextHubNotes,
              canonStatus: item.canonStatus,
              isSecret: nextIsSecret,
              updatedAt: now,
            })
            .where(eq(entities.id, matched.id));

          entityById.set(matched.id, {
            ...matched,
            aliasesJson: JSON.stringify(mergedAliases),
            summary: nextSummary,
            hubNotesMd: nextHubNotes,
            canonStatus: item.canonStatus,
            isSecret: nextIsSecret,
            updatedAt: now,
          });
          entityIdByKey.set(normalizeEntityLookupKey(item.name), matched.id);
          for (const alias of mergedAliases) {
            const key = normalizeEntityLookupKey(alias);
            if (key) entityIdByKey.set(key, matched.id);
          }
          touchedEntityIds.push(matched.id);
        } else {
          if (item.archiveReason?.trim()) {
            // Do not create a brand-new entity solely for an archival notice
            continue;
          }

          const baseSlug = slugifyEntityName(item.name);
          let slug = baseSlug;
          let suffix = 2;
          while (usedSlugs.has(slug)) {
            slug = `${baseSlug}-${suffix}`;
            suffix += 1;
          }
          usedSlugs.add(slug);

          const newEntityId = randomUUID();
          const newAliases = Array.from(new Set(item.aliases ?? []));
          const newEntityRow = {
            id: newEntityId,
            worldId,
            type: item.type,
            slug,
            name: item.name,
            aliasesJson: JSON.stringify(newAliases),
            summary: item.summary,
            hubNotesMd: item.hubNoteMd.trim(),
            canonStatus: item.canonStatus,
            isSecret: item.isSecret ? 1 : 0,
            updatedAt: now,
          };

          await tx.insert(entities).values(newEntityRow);
          entityById.set(newEntityId, newEntityRow);
          entityIdByKey.set(normalizeEntityLookupKey(item.name), newEntityId);
          for (const alias of newAliases) {
            const key = normalizeEntityLookupKey(alias);
            if (key) entityIdByKey.set(key, newEntityId);
          }
          touchedEntityIds.push(newEntityId);

          if (
            primaryMap &&
            (item.type === 'settlement' || item.type === 'region')
          ) {
            const existingMarkers = await tx
              .select()
              .from(mapMarkers)
              .where(
                and(
                  eq(mapMarkers.worldId, worldId),
                  eq(mapMarkers.mapId, primaryMap.id),
                  eq(mapMarkers.entityId, newEntityId)
                )
              );

            if (existingMarkers.length === 0) {
              await tx.insert(mapMarkers).values({
                id: randomUUID(),
                worldId,
                mapId: primaryMap.id,
                entityId: newEntityId,
                xNorm: null,
                yNorm: null,
                placementStatus: 'UNPLACED',
                iconType: item.type === 'region' ? 'region' : 'city',
                overrideColorKey: null,
              });
              atlasTouched = true;
            }
          }
        }
      }

      // 2. Timeline events (created before era states so milestones can link)
      const milestoneIdByTitleKey = new Map<string, string>();
      const existingEvents = await tx
        .select()
        .from(timelineEvents)
        .where(eq(timelineEvents.worldId, worldId));

      for (const evt of existingEvents) {
        milestoneIdByTitleKey.set(normalizeEntityLookupKey(evt.title), evt.id);
      }

      for (const evt of mutations.timelineEvents) {
        const era = eraByKey.get(normalizeEraKey(evt.eraCode));
        if (!era) continue;

        const linkedEntityIds = evt.linkedEntityNames
          .map((name) => entityIdByKey.get(normalizeEntityLookupKey(name)))
          .filter((id): id is string => Boolean(id));

        const duplicate = existingEvents.find(
          (e) =>
            e.eraId === era.id &&
            (e.year ?? null) === (evt.year ?? null) &&
            e.sequenceOrder === evt.sequenceOrder &&
            normalizeEntityLookupKey(e.title) ===
              normalizeEntityLookupKey(evt.title)
        );

        if (duplicate) {
          milestoneIdByTitleKey.set(
            normalizeEntityLookupKey(evt.title),
            duplicate.id
          );
          continue;
        }

        const dateDisplay = formatWorldDate(
          {
            eraCode: era.code,
            year: evt.year ?? null,
            monthIndex: evt.monthIndex ?? null,
            day: evt.day ?? null,
            precision: evt.datePrecision,
          },
          'FULL',
          calendarConfig
        );

        const newEventId = randomUUID();
        const newEventRow = {
          id: newEventId,
          worldId,
          eraId: era.id,
          year: evt.year ?? null,
          monthIndex: evt.monthIndex ?? null,
          day: evt.day ?? null,
          sequenceOrder: evt.sequenceOrder ?? 0,
          datePrecision: evt.datePrecision,
          dateDisplay,
          title: evt.title,
          description: evt.description,
          canonStatus: evt.canonStatus,
          isSecret: evt.isSecret ? 1 : 0,
          linkedEntitiesJson: JSON.stringify(linkedEntityIds),
          sourceRef: `proposal:${proposalId}`,
        };

        await tx.insert(timelineEvents).values(newEventRow);
        existingEvents.push(newEventRow);
        milestoneIdByTitleKey.set(
          normalizeEntityLookupKey(evt.title),
          newEventId
        );
      }

      // 3. Entity era states
      const existingStates = await tx
        .select()
        .from(entityEraStates)
        .where(eq(entityEraStates.worldId, worldId));

      for (const state of mutations.eraStates) {
        const entityId = entityIdByKey.get(
          normalizeEntityLookupKey(state.entityName)
        );
        const era = eraByKey.get(normalizeEraKey(state.eraCode));
        if (!entityId || !era) continue;

        const controllingFactionId = state.controllingFactionName
          ? entityIdByKey.get(
              normalizeEntityLookupKey(state.controllingFactionName)
            ) ?? null
          : null;

        const timelineMilestoneId = state.milestoneTitle
          ? milestoneIdByTitleKey.get(
              normalizeEntityLookupKey(state.milestoneTitle)
            ) ?? null
          : null;

        const duplicate = existingStates.find(
          (s) =>
            s.entityId === entityId &&
            s.eraId === era.id &&
            (s.yearFrom ?? null) === (state.yearFrom ?? null) &&
            s.sequenceOrder === state.sequenceOrder &&
            s.statusLabel === state.statusLabel
        );
        if (duplicate) continue;

        const newStateRow = {
          id: randomUUID(),
          worldId,
          entityId,
          eraId: era.id,
          yearFrom: state.yearFrom ?? null,
          yearTo: state.yearTo ?? null,
          monthIndex: state.monthIndex ?? null,
          day: state.day ?? null,
          timelineMilestoneId,
          sequenceOrder: state.sequenceOrder ?? 0,
          controllingFactionId,
          alignmentColorKey: state.alignmentColorKey,
          statusLabel: state.statusLabel,
          notes: state.notes ?? null,
          canonStatus: state.canonStatus,
        };

        await tx.insert(entityEraStates).values(newStateRow);
        existingStates.push(newStateRow);
        atlasTouched = true;
      }

      // 4. Entity relations
      const existingRelations = await tx
        .select()
        .from(entityRelations)
        .where(eq(entityRelations.worldId, worldId));

      for (const rel of mutations.relations) {
        const fromEntityId = entityIdByKey.get(
          normalizeEntityLookupKey(rel.fromName)
        );
        const toEntityId = entityIdByKey.get(
          normalizeEntityLookupKey(rel.toName)
        );
        if (!fromEntityId || !toEntityId) continue;

        const duplicate = existingRelations.find(
          (r) =>
            r.fromEntityId === fromEntityId &&
            r.toEntityId === toEntityId &&
            r.relationType === rel.relationType
        );
        if (duplicate) {
          await tx
            .update(entityRelations)
            .set({
              canonStatus: rel.canonStatus,
              isSecret: rel.isSecret ? 1 : 0,
            })
            .where(eq(entityRelations.id, duplicate.id));
          continue;
        }

        const newRelationRow = {
          id: randomUUID(),
          worldId,
          fromEntityId,
          toEntityId,
          relationType: rel.relationType,
          metadataJson: '{}',
          canonStatus: rel.canonStatus,
          isSecret: rel.isSecret ? 1 : 0,
        };
        await tx.insert(entityRelations).values(newRelationRow);
        existingRelations.push(newRelationRow);
      }

      // 5. Open question updates
      for (const qu of mutations.questionUpdates) {
        const hintKey = normalizeQuestionCode(qu.codeOrHint);
        const matchedQuestion =
          (qu.questionId
            ? worldQuestions.find((q) => q.id === qu.questionId)
            : undefined) ??
          worldQuestions.find(
            (q) => q.code && normalizeQuestionCode(q.code) === hintKey
          ) ??
          worldQuestions.find((q) =>
            q.question.toLowerCase().includes(qu.codeOrHint.toLowerCase())
          );

        if (matchedQuestion) {
          await tx
            .update(openQuestions)
            .set({
              status: qu.newStatus,
              answerSummary: qu.answerSummary,
            })
            .where(eq(openQuestions.id, matchedQuestion.id));
        }
      }

      // 6. GOOGLE_DOC_DIFF reconciliation: update docBindings & entitySources on approval
      if (proposal.origin === 'GOOGLE_DOC_DIFF') {
        const diffMeta = parseGoogleDocDiffRawInput(proposal.rawInput);
        if (diffMeta) {
          const [binding] = await tx
            .select()
            .from(docBindings)
            .where(
              and(
                eq(docBindings.id, diffMeta.docBindingId),
                eq(docBindings.worldId, worldId)
              )
            )
            .limit(1);

          if (binding) {
            await tx
              .update(docBindings)
              .set({
                lastSyncedHash: diffMeta.newHash,
                lastSyncedText: diffMeta.newAba1Text,
                lastModifiedTime:
                  diffMeta.modifiedTime ?? binding.lastModifiedTime,
                lastRevisionId: diffMeta.revisionId ?? binding.lastRevisionId,
              })
              .where(eq(docBindings.id, binding.id));

            for (const item of mutations.entitiesToUpsert) {
              const resolvedId =
                (item.existingEntityId &&
                entityById.has(item.existingEntityId)
                  ? item.existingEntityId
                  : undefined) ??
                entityIdByKey.get(normalizeEntityLookupKey(item.name));

              if (!resolvedId) continue;

              const [existingSource] = await tx
                .select()
                .from(entitySources)
                .where(
                  and(
                    eq(entitySources.entityId, resolvedId),
                    eq(entitySources.docBindingId, binding.id)
                  )
                )
                .limit(1);

              if (item.archiveReason?.trim()) {
                if (existingSource) {
                  const archivePrefix = `[ARQUIVADO: ${item.archiveReason.trim()}]`;
                  const nextExcerpt = existingSource.excerptMd.includes(
                    archivePrefix
                  )
                    ? existingSource.excerptMd
                    : `${archivePrefix}\n\n${existingSource.excerptMd}`;

                  await tx
                    .update(entitySources)
                    .set({
                      excerptMd: nextExcerpt,
                      canonStatus: item.canonStatus,
                      lastReconciledHash: diffMeta.newHash,
                    })
                    .where(eq(entitySources.id, existingSource.id));
                }
              } else {
                const nextExcerpt =
                  item.hubNoteMd.trim() || item.summary.trim() || '';
                if (existingSource) {
                  await tx
                    .update(entitySources)
                    .set({
                      excerptMd: nextExcerpt || existingSource.excerptMd,
                      canonStatus: item.canonStatus,
                      lastReconciledHash: diffMeta.newHash,
                    })
                    .where(eq(entitySources.id, existingSource.id));
                } else {
                  await tx.insert(entitySources).values({
                    id: randomUUID(),
                    worldId,
                    entityId: resolvedId,
                    docBindingId: binding.id,
                    excerptMd: nextExcerpt,
                    canonStatus: item.canonStatus,
                    lastReconciledHash: diffMeta.newHash,
                  });
                }
              }
            }
          }
        }
      }

      // 7. Record DB mutations applied in sync_audit_log for retry idempotency
      const initialAuditResults: AuditResultsPayload = {
        dbMutationsApplied: true,
        entityIds: touchedEntityIds,
        updatedAtlasNeeded: atlasTouched,
        appliedHubEntryUuids: [],
        docResults: [],
      };

      if (existingAudit) {
        await tx
          .update(syncAuditLog)
          .set({
            appliedSummary: mutations.summary,
            resultsJson: JSON.stringify(initialAuditResults),
          })
          .where(eq(syncAuditLog.id, existingAudit.id));
      } else {
        await tx.insert(syncAuditLog).values({
          id: auditId,
          worldId,
          proposalId,
          appliedSummary: mutations.summary,
          resultsJson: JSON.stringify(initialAuditResults),
          createdAt: now,
        });
      }

      return { touchedEntityIds, atlasTouched };
    });

    appliedEntityIds = txOutcome.touchedEntityIds;
    updatedAtlasNeeded = txOutcome.atlasTouched;
  }

  // Execute only PENDING / FAILED Google Doc writes (never re-write APPLIED rows)
  const worldBindings = await db
    .select()
    .from(docBindings)
    .where(eq(docBindings.worldId, worldId));
  const bindingByDocId = new Map(worldBindings.map((b) => [b.googleDocId, b]));

  for (const write of docWrites) {
    if (write.applyStatus === 'APPLIED') {
      continue;
    }

    try {
      const ensuredTab = await docsAdapter.ensureHubTab(
        write.targetDocId,
        write.targetTabTitle
      );

      const binding = bindingByDocId.get(write.targetDocId);
      if (binding && binding.hubTabId !== ensuredTab.tabId) {
        await db
          .update(docBindings)
          .set({
            hubTabId: ensuredTab.tabId,
            hubTabTitle: ensuredTab.title,
          })
          .where(eq(docBindings.id, binding.id));
      }

      const appendRes = await docsAdapter.appendToTab(
        write.targetDocId,
        ensuredTab.tabId,
        write.proposedDocAppendMd
      );

      await db
        .update(syncProposalDocWrites)
        .set({
          applyStatus: 'APPLIED',
          docRevisionAfter: appendRes.revisionId ?? null,
          errorMessage: null,
        })
        .where(eq(syncProposalDocWrites.id, write.id));
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await db
        .update(syncProposalDocWrites)
        .set({
          applyStatus: 'FAILED',
          errorMessage,
        })
        .where(eq(syncProposalDocWrites.id, write.id));
    }
  }

  const finalWrites = await db
    .select()
    .from(syncProposalDocWrites)
    .where(eq(syncProposalDocWrites.proposalId, proposalId));

  const docResults: DocWriteApplyResult[] = finalWrites.map((w) => ({
    writeId: w.id,
    targetDocId: w.targetDocId,
    applyStatus: w.applyStatus,
    docRevisionAfter: w.docRevisionAfter,
    errorMessage: w.errorMessage,
  }));

  const appliedHubEntryUuids = finalWrites
    .filter((w) => w.applyStatus === 'APPLIED')
    .map((w) => w.hubEntryUuid);

  const allSucceeded = finalWrites.every((w) => w.applyStatus === 'APPLIED');
  const proposalStatus: ApplyProposalResult['proposalStatus'] = allSucceeded
    ? 'APPROVED'
    : 'PARTIAL_FAILED';

  const finalAuditResults: AuditResultsPayload = {
    dbMutationsApplied: true,
    entityIds: appliedEntityIds,
    updatedAtlasNeeded,
    appliedHubEntryUuids,
    docResults,
  };

  await db
    .update(syncAuditLog)
    .set({
      appliedSummary: mutations.summary,
      resultsJson: JSON.stringify(finalAuditResults),
    })
    .where(eq(syncAuditLog.id, auditId));

  if (allSucceeded) {
    await db
      .update(syncProposals)
      .set({
        status: 'APPROVED',
        resolvedAt: now,
      })
      .where(eq(syncProposals.id, proposalId));
  } else {
    await db
      .update(syncProposals)
      .set({
        status: 'PENDING',
        resolvedAt: null,
      })
      .where(eq(syncProposals.id, proposalId));
  }

  return {
    proposalStatus,
    docResults,
    updatedAtlasNeeded,
  };
}

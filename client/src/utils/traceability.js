const STOPWORDS = new Set([
  "about", "after", "again", "against", "allow", "already", "also", "among",
  "another", "being", "below", "between", "both", "build", "could", "create",
  "does", "doing", "during", "each", "either", "every", "from", "have", "having",
  "here", "include", "including", "into", "just", "keep", "like", "make", "many",
  "maybe", "more", "most", "much", "must", "need", "needs", "only", "other",
  "over", "page", "pages", "please", "project", "provide", "rather", "really",
  "same", "should", "show", "showing", "simple", "some", "something", "such",
  "support", "system", "team", "than", "that", "their", "them", "then", "there",
  "these", "they", "thing", "this", "those", "through", "using", "very", "want",
  "wants", "well", "were", "what", "when", "where", "which", "while", "will",
  "with", "within", "without", "would", "your",
]);

/**
 * Builds a normalized string together with a per-character index map back into
 * the original raw string so matches survive collapsed whitespace and smart quotes.
 */
function buildNormalizedIndexMap(rawText) {
  let normalized = "";
  const indexMap = [];
  let inWhitespace = false;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    if (/\s/.test(ch)) {
      if (normalized.length > 0 && !inWhitespace) {
        normalized += " ";
        indexMap.push(i);
        inWhitespace = true;
      }
      continue;
    }

    inWhitespace = false;
    let mapped = ch;
    if (ch === "\u201C" || ch === "\u201D") mapped = '"';
    else if (ch === "\u2018" || ch === "\u2019") mapped = "'";

    normalized += mapped;
    indexMap.push(i);
  }

  if (normalized.endsWith(" ")) {
    normalized = normalized.slice(0, -1);
    indexMap.pop();
  }

  return { normalized, indexMap };
}

function lineNumberAt(text, index) {
  if (!text || index <= 0) return 1;
  let line = 1;
  const limit = Math.min(index, text.length);
  for (let i = 0; i < limit; i++) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

function rangesOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

/**
 * Finds all exact occurrences of a quote inside sourceText (matching the backend's
 * whitespace and smart-quote normalization). Never manufactures a match.
 */
export function findEvidenceMatches(sourceText, quote) {
  if (typeof sourceText !== "string" || typeof quote !== "string") return [];
  if (sourceText.length === 0 || quote.trim().length === 0) return [];

  const { normalized: normSource, indexMap } = buildNormalizedIndexMap(sourceText);
  const { normalized: normQuote } = buildNormalizedIndexMap(quote);

  if (!normQuote || !normSource) return [];

  const matches = [];
  let searchFrom = 0;

  while (searchFrom <= normSource.length - normQuote.length) {
    const foundAt = normSource.indexOf(normQuote, searchFrom);
    if (foundAt === -1) break;

    const endNormIndex = foundAt + normQuote.length - 1;
    const rawStart = indexMap[foundAt];
    const rawEnd = indexMap[endNormIndex] + 1;

    matches.push({
      start: rawStart,
      end: rawEnd,
      lineStart: lineNumberAt(sourceText, rawStart),
      lineEnd: lineNumberAt(sourceText, Math.max(rawStart, rawEnd - 1)),
      matchedText: sourceText.slice(rawStart, rawEnd),
    });

    searchFrom = foundAt + 1;
  }

  return matches;
}

/**
 * Resolves exact source evidence metadata for one requirement while avoiding
 * assigning the same occurrence to repeated phrases when multiple occurrences exist.
 */
export function resolveEvidenceForItem(item, sourceText, claimedRanges = []) {
  if (!item || typeof item !== "object") {
    return {
      status: "unverified",
      quote: null,
      start: null,
      end: null,
      lineStart: null,
      lineEnd: null,
      occurrenceIndex: null,
      totalOccurrences: 0,
      matches: [],
    };
  }

  if (item.originalStatus === "missing" && !item.evidence) {
    return {
      status: item.userNote ? "user-clarification" : "missing",
      quote: null,
      start: null,
      end: null,
      lineStart: null,
      lineEnd: null,
      occurrenceIndex: null,
      totalOccurrences: 0,
      matches: [],
    };
  }

  if (!item.evidence || typeof item.evidence !== "string" || !item.evidence.trim()) {
    return {
      status: "unverified",
      quote: null,
      start: null,
      end: null,
      lineStart: null,
      lineEnd: null,
      occurrenceIndex: null,
      totalOccurrences: 0,
      matches: [],
    };
  }

  const matches = findEvidenceMatches(sourceText, item.evidence);

  if (matches.length === 0) {
    return {
      status: "unverified",
      quote: item.evidence,
      start: null,
      end: null,
      lineStart: null,
      lineEnd: null,
      occurrenceIndex: null,
      totalOccurrences: 0,
      matches: [],
    };
  }

  // Prefer the first occurrence not already claimed by another requirement
  let chosenIndex = matches.findIndex(
    (candidate) => !claimedRanges.some((claimed) => rangesOverlap(candidate, claimed))
  );
  let status = "verified";

  if (chosenIndex === -1) {
    // Every occurrence is already claimed — explicitly surface ambiguity instead of faking certainty
    chosenIndex = 0;
    status = "ambiguous";
  } else if (matches.length > 1) {
    // Multiple occurrences exist; we assigned a distinct one, mark occurrence index transparently
    status = "ambiguous";
  }

  const chosen = matches[chosenIndex];
  if (chosen && status === "verified") {
    claimedRanges.push({ start: chosen.start, end: chosen.end });
  } else if (chosen && !claimedRanges.some((c) => c.start === chosen.start && c.end === chosen.end)) {
    claimedRanges.push({ start: chosen.start, end: chosen.end });
  }

  return {
    status,
    quote: item.evidence,
    start: chosen.start,
    end: chosen.end,
    lineStart: chosen.lineStart,
    lineEnd: chosen.lineEnd,
    occurrenceIndex: chosenIndex + 1,
    totalOccurrences: matches.length,
    matches,
  };
}

/**
 * Returns the active display evidence state for a review item, ensuring Missing
 * items never surface a source quotation in the active UI.
 */
export function getActiveEvidenceMeta(item) {
  if (!item) {
    return { status: "unverified", label: "Unverified evidence", meta: null };
  }

  if (item.status === "missing") {
    return {
      status: "missing",
      label: "Not stated in request",
      meta: null,
    };
  }

  if (item.originalStatus === "missing" && !item.evidence) {
    return {
      status: item.userNote ? "user-clarification" : "unverified",
      label: item.userNote ? "User clarification" : "Unverified evidence",
      meta: null,
    };
  }

  const meta = item.sourceEvidence;
  if (!meta || meta.status === "unverified") {
    return {
      status: "unverified",
      label: "Unverified evidence",
      meta: meta || null,
    };
  }

  if (meta.status === "ambiguous") {
    return {
      status: "ambiguous",
      label: `Repeated phrase (${meta.occurrenceIndex}/${meta.totalOccurrences})`,
      meta,
    };
  }

  return {
    status: "verified",
    label: meta.lineStart ? `Verified · L${meta.lineStart}` : "Verified quote",
    meta,
  };
}

/**
 * Hydrates sourceEvidence metadata for every review item against an immutable
 * submittedRequest snapshot. Preserves all existing item fields and stable IDs.
 */
export function attachSourceTraceability(reviewItems = [], submittedRequest = "") {
  if (!Array.isArray(reviewItems)) return [];
  const source = typeof submittedRequest === "string" ? submittedRequest : "";
  const claimedRanges = [];

  return reviewItems.map((item) => {
    const sourceEvidence = resolveEvidenceForItem(item, source, claimedRanges);
    return {
      ...item,
      sourceEvidence,
    };
  });
}

function tokenize(text) {
  if (typeof text !== "string") return [];
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    .map((w) => {
      if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
      if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
      if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
      if (w.length > 4 && w.endsWith("s")) return w.slice(0, -1);
      return w;
    });

  return [...new Set(words)];
}

function sharedTokens(tokensA, tokensB) {
  const setB = new Set(tokensB);
  return tokensA.filter((t) => setB.has(t));
}

function isConservativeTextMatch(tokensA, tokensB, textA, textB) {
  const shared = sharedTokens(tokensA, tokensB);
  if (shared.length >= 2) {
    return { matched: true, shared };
  }
  const minTokens = Math.min(tokensA.length, tokensB.length);
  if (shared.length === 1 && minTokens > 0 && minTokens <= 2) {
    return { matched: true, shared };
  }
  // Exact phrase fallback only for short specific labels (>= 6 chars)
  const normA = String(textA || "").toLowerCase().trim();
  const normB = String(textB || "").toLowerCase().trim();
  if (
    normA.length >= 6 &&
    normB.length >= 6 &&
    (normA.includes(normB) || normB.includes(normA))
  ) {
    return { matched: true, shared: shared.length ? shared : ["exact-phrase"] };
  }
  return { matched: false, shared: [] };
}

/**
 * Builds a deterministic, zero-LLM traceability link graph across requirements,
 * deliverables, client questions, and optional future Phase 9D/9E artifacts
 * (tasks, estimates, proposal sections).
 *
 * Explicit ID links (linkedRequirementIds / dependsOn) are marked "explicit".
 * Text-based links require conservative token overlap and are always flagged
 * "requiresReview: true" so users are never misled by inferred relationships.
 */
export function buildTraceabilityGraph({
  reviewItems = [],
  deliverables = [],
  questions = [],
  tasks = [],
  proposalSections = [],
} = {}) {
  const safeItems = Array.isArray(reviewItems) ? reviewItems : [];
  const safeDeliverables = Array.isArray(deliverables) ? deliverables : [];
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeProposal = Array.isArray(proposalSections) ? proposalSections : [];

  const linksByItemId = {};
  for (const item of safeItems) {
    linksByItemId[item.id] = {
      deliverables: [],
      questions: [],
      relatedItems: [],
      tasks: [],
      proposalSections: [],
    };
  }

  const itemTokens = new Map();
  for (const item of safeItems) {
    itemTokens.set(item.id, tokenize(`${item.text || ""} ${item.evidence || ""}`));
  }

  // 1. Requirement -> Deliverable links
  for (const deliverable of safeDeliverables) {
    const explicitIds = Array.isArray(deliverable.linkedRequirementIds)
      ? deliverable.linkedRequirementIds
      : [];
    const delTokens = tokenize(deliverable.item);

    for (const item of safeItems) {
      if (explicitIds.includes(item.id) || explicitIds.includes(item.traceId)) {
        linksByItemId[item.id].deliverables.push({
          id: deliverable.id,
          traceId: deliverable.traceId || deliverable.id,
          label: deliverable.item,
          linkSource: "explicit",
          sharedTerms: [],
          reason: "Explicitly linked to this requirement.",
          requiresReview: false,
        });
        continue;
      }

      const match = isConservativeTextMatch(
        itemTokens.get(item.id),
        delTokens,
        item.text,
        deliverable.item
      );
      if (match.matched) {
        linksByItemId[item.id].deliverables.push({
          id: deliverable.id,
          traceId: deliverable.traceId || deliverable.id,
          label: deliverable.item,
          linkSource: "keyword-match",
          sharedTerms: match.shared,
          reason: `Shares terms (${match.shared.join(", ")}) with this requirement — verify scope impact.`,
          requiresReview: true,
        });
      }
    }
  }

  // 2. Requirement -> Client Question links
  for (const question of safeQuestions) {
    const explicitIds = Array.isArray(question.linkedRequirementIds)
      ? question.linkedRequirementIds
      : [];
    const qText = `${question.question || ""} ${question.reason || ""}`;
    const qTokens = tokenize(qText);

    for (const item of safeItems) {
      if (explicitIds.includes(item.id) || explicitIds.includes(item.traceId)) {
        linksByItemId[item.id].questions.push({
          id: question.id,
          traceId: question.traceId || question.id,
          label: question.question,
          priority: question.priority || "Medium",
          linkSource: "explicit",
          sharedTerms: [],
          reason: "Explicitly addresses this requirement.",
          requiresReview: false,
        });
        continue;
      }

      const match = isConservativeTextMatch(
        itemTokens.get(item.id),
        qTokens,
        item.text,
        question.question
      );
      if (match.matched) {
        linksByItemId[item.id].questions.push({
          id: question.id,
          traceId: question.traceId || question.id,
          label: question.question,
          priority: question.priority || "Medium",
          linkSource: "keyword-match",
          sharedTerms: match.shared,
          reason: `Shares terms (${match.shared.join(", ")}) with this client question.`,
          requiresReview: true,
        });
      }
    }
  }

  // 3. Requirement <-> Requirement / Missing Decision links
  for (let i = 0; i < safeItems.length; i++) {
    for (let j = i + 1; j < safeItems.length; j++) {
      const a = safeItems[i];
      const b = safeItems[j];
      const match = isConservativeTextMatch(
        itemTokens.get(a.id),
        itemTokens.get(b.id),
        a.text,
        b.text
      );
      if (match.matched) {
        linksByItemId[a.id].relatedItems.push({
          id: b.id,
          traceId: b.traceId || b.id,
          label: b.text,
          status: b.status,
          linkSource: "keyword-match",
          sharedTerms: match.shared,
          reason: `Overlapping scope terms (${match.shared.join(", ")}).`,
          requiresReview: true,
        });
        linksByItemId[b.id].relatedItems.push({
          id: a.id,
          traceId: a.traceId || a.id,
          label: a.text,
          status: a.status,
          linkSource: "keyword-match",
          sharedTerms: match.shared,
          reason: `Overlapping scope terms (${match.shared.join(", ")}).`,
          requiresReview: true,
        });
      }
    }
  }

  // 4. Optional Phase 9D Extension Point: Estimation Tasks & Dependencies
  for (const task of safeTasks) {
    const linked = Array.isArray(task.linkedRequirementIds)
      ? task.linkedRequirementIds
      : [];
    for (const item of safeItems) {
      if (linked.includes(item.id) || linked.includes(item.traceId)) {
        linksByItemId[item.id].tasks.push({
          id: task.id,
          label: task.title || task.name || task.id,
          dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [],
          linkSource: "explicit",
          reason: "Task explicitly estimates this requirement.",
          requiresReview: true,
        });
      }
    }
  }

  // 5. Optional Phase 9E Extension Point: Proposal / SOW Sections
  for (const section of safeProposal) {
    const linked = Array.isArray(section.linkedRequirementIds)
      ? section.linkedRequirementIds
      : [];
    for (const item of safeItems) {
      if (linked.includes(item.id) || linked.includes(item.traceId)) {
        linksByItemId[item.id].proposalSections.push({
          id: section.id,
          label: section.title || section.id,
          linkSource: "explicit",
          reason: "Proposal section references this requirement.",
          requiresReview: true,
        });
      }
    }
  }

  return {
    itemsById: new Map(safeItems.map((i) => [i.id, i])),
    linksByItemId,
    tasksById: new Map(safeTasks.map((t) => [t.id, t])),
    tasks: safeTasks,
  };
}

/**
 * Deterministic change-impact analyzer for a single requirement.
 * Returns direct impacts, indirect impacts (1-hop via shared deliverables or task
 * dependencies), and an explicit "unknown" entry when no link can be verified.
 */
export function analyzeChangeImpact(item, graph) {
  if (!item || !graph || !graph.linksByItemId) return [];
  const links = graph.linksByItemId[item.id];
  if (!links) return [];

  const impacts = [];
  const seen = new Set();

  const pushImpact = (entry) => {
    const key = `${entry.elementType}:${entry.elementId}`;
    if (seen.has(key)) return;
    seen.add(key);
    impacts.push(entry);
  };

  // Direct: Deliverables
  for (const d of links.deliverables) {
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: "deliverable",
      elementId: d.id,
      elementTraceId: d.traceId,
      elementLabel: d.label,
      impactType: "direct",
      linkSource: d.linkSource,
      reason: d.reason,
      requiresReview: true,
    });
  }

  // Direct: Client Questions
  for (const q of links.questions) {
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: "question",
      elementId: q.id,
      elementTraceId: q.traceId,
      elementLabel: q.label,
      impactType: "direct",
      linkSource: q.linkSource,
      reason: q.reason,
      requiresReview: q.requiresReview,
    });
  }

  // Direct: Related requirements / missing decisions
  for (const rel of links.relatedItems) {
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: rel.status === "missing" ? "missing-decision" : "requirement",
      elementId: rel.id,
      elementTraceId: rel.traceId,
      elementLabel: rel.label,
      impactType: "direct",
      linkSource: rel.linkSource,
      reason: rel.reason,
      requiresReview: true,
    });
  }

  // Direct: Linked Phase 9D Estimation tasks + Indirect dependent tasks
  const directlyHitTaskIds = new Set();
  for (const task of links.tasks) {
    directlyHitTaskIds.add(task.id);
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: "task",
      elementId: task.id,
      elementTraceId: task.id,
      elementLabel: task.label,
      impactType: "direct",
      linkSource: "explicit",
      reason: task.reason,
      requiresReview: true,
    });
  }

  if (directlyHitTaskIds.size > 0 && Array.isArray(graph.tasks)) {
    // BFS over explicit dependsOn edges to find downstream indirect task impacts
    const queue = [...directlyHitTaskIds];
    const visited = new Set(directlyHitTaskIds);
    while (queue.length > 0) {
      const upstreamId = queue.shift();
      for (const candidate of graph.tasks) {
        const deps = Array.isArray(candidate.dependsOn) ? candidate.dependsOn : [];
        if (deps.includes(upstreamId) && !visited.has(candidate.id)) {
          visited.add(candidate.id);
          queue.push(candidate.id);
          pushImpact({
            changedRequirementId: item.id,
            changedTraceId: item.traceId || item.id,
            elementType: "task",
            elementId: candidate.id,
            elementTraceId: candidate.id,
            elementLabel: candidate.title || candidate.name || candidate.id,
            impactType: "indirect",
            linkSource: "explicit",
            reason: `Depends on affected task "${upstreamId}".`,
            requiresReview: true,
          });
        }
      }
    }
  }

  // Direct: Linked Phase 9E Proposal sections
  for (const section of links.proposalSections) {
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: "proposal",
      elementId: section.id,
      elementTraceId: section.id,
      elementLabel: section.label,
      impactType: "direct",
      linkSource: "explicit",
      reason: section.reason,
      requiresReview: true,
    });
  }

  // Indirect: other requirements sharing a directly affected deliverable
  const directDelIds = new Set(links.deliverables.map((d) => d.id));
  if (directDelIds.size > 0) {
    for (const [otherId, otherLinks] of Object.entries(graph.linksByItemId)) {
      if (otherId === item.id) continue;
      const sharedDel = otherLinks.deliverables.find((d) => directDelIds.has(d.id));
      if (sharedDel) {
        const otherItem = graph.itemsById.get(otherId);
        if (otherItem) {
          pushImpact({
            changedRequirementId: item.id,
            changedTraceId: item.traceId || item.id,
            elementType: otherItem.status === "missing" ? "missing-decision" : "requirement",
            elementId: otherItem.id,
            elementTraceId: otherItem.traceId || otherItem.id,
            elementLabel: otherItem.text,
            impactType: "indirect",
            linkSource: "shared-deliverable",
            reason: `Shares affected deliverable "${sharedDel.label}".`,
            requiresReview: true,
          });
        }
      }
    }
  }

  // Honest unknown entry when no deterministic link can be established
  if (impacts.length === 0) {
    pushImpact({
      changedRequirementId: item.id,
      changedTraceId: item.traceId || item.id,
      elementType: "unknown",
      elementId: `unknown-${item.id}`,
      elementTraceId: "UNKNOWN",
      elementLabel: "No confirmed downstream links detected",
      impactType: "unknown",
      linkSource: "none",
      reason:
        "No explicit or term-matched deliverable, question, or dependency link was found. Review downstream scope manually.",
      requiresReview: true,
    });
  }

  return impacts;
}

/**
 * Computes change impacts across every currently user-corrected requirement.
 */
export function analyzeAllChangesImpact(reviewItems = [], graph) {
  if (!Array.isArray(reviewItems) || !graph) return [];
  const changed = reviewItems.filter((item) => item.isUserCorrected);

  return changed.map((item) => ({
    item,
    impacts: analyzeChangeImpact(item, graph),
  }));
}

/**
 * Creates an immutable change-log entry when a user reclassifies a requirement.
 */
export function createChangeEvent({
  item,
  fromStatus,
  toStatus,
  note = null,
  revision = 1,
}) {
  return {
    id: `chg-${revision}-${item.id}`,
    revision,
    timestamp: new Date().toISOString(),
    itemId: item.id,
    traceId: item.traceId || item.id,
    itemText: item.text,
    changeType:
      toStatus === item.originalStatus ? "reverted-to-original" : "reclassified",
    fromStatus,
    toStatus,
    note: note || null,
  };
}

/**
 * Computes concise traceability coverage metrics for the UI summary strip.
 */
export function getTraceabilitySummary(reviewItems = []) {
  const safe = Array.isArray(reviewItems) ? reviewItems : [];
  let verified = 0;
  let ambiguous = 0;
  let unverified = 0;
  let missing = 0;
  let userClarifications = 0;
  let userEdited = 0;

  for (const item of safe) {
    if (item.isUserCorrected) userEdited += 1;
    const active = getActiveEvidenceMeta(item);
    if (active.status === "verified") verified += 1;
    else if (active.status === "ambiguous") ambiguous += 1;
    else if (active.status === "missing") missing += 1;
    else if (active.status === "user-clarification") userClarifications += 1;
    else unverified += 1;
  }

  return {
    total: safe.length,
    verified,
    ambiguous,
    unverified,
    missing,
    userClarifications,
    userEdited,
  };
}

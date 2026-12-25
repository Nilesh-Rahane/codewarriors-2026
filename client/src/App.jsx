import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "./components/Navbar.jsx";
import Hero from "./components/Hero.jsx";
import Workspace from "./components/Workspace.jsx";
import AnalysisResults from "./components/AnalysisResults.jsx";
import Features from "./components/Features.jsx";
import ProductPreview from "./components/ProductPreview.jsx";
import Footer from "./components/Footer.jsx";
import Toast from "./components/Toast.jsx";
import { EXAMPLE_REQUEST } from "./data/sampleData.js";
import { analyzeProjectRequest } from "./services/analyzeApi.js";
import { generateProjectEstimateRequest } from "./services/estimateApi.js";
import { generateProjectProposalRequest } from "./services/proposalApi.js";
import {
  CLASSIFICATION_LABELS,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  hydrateReviewState,
  moveReviewItem,
  restoreAiReviewState,
} from "./utils/analysisReview.js";
import {
  buildEstimatePayload,
  computeEstimateInputSignature,
  extractTraceableTasks,
  isEstimateStale,
} from "./utils/estimation.js";
import {
  buildProposalPayload,
  computeProposalInputSignature,
  extractTraceableProposalSections,
  formatProposalForCopy,
  hydrateEditableProposal,
  isProposalStale,
} from "./utils/proposal.js";
import {
  buildTraceabilityGraph,
  createChangeEvent,
} from "./utils/traceability.js";

export default function App() {
  const [requestText, setRequestText] = useState("");
  const [submittedRequest, setSubmittedRequest] = useState("");
  const [status, setStatus] = useState("idle"); // "idle" | "loading" | "success" | "error"
  const [error, setError] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [reviewItems, setReviewItems] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [checkedDeliverables, setCheckedDeliverables] = useState({});
  const [changeLog, setChangeLog] = useState([]);
  const [reviewRevision, setReviewRevision] = useState(0);
  const [draftBrief, setDraftBrief] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [estimateStatus, setEstimateStatus] = useState("idle"); // "idle" | "loading" | "success" | "error"
  const [estimateError, setEstimateError] = useState(null);
  const [estimateSignature, setEstimateSignature] = useState("");
  const [proposal, setProposal] = useState(null);
  const [proposalStatus, setProposalStatus] = useState("idle"); // "idle" | "loading" | "success" | "error"
  const [proposalError, setProposalError] = useState(null);
  const [proposalSignature, setProposalSignature] = useState("");
  const [editableProposalSections, setEditableProposalSections] = useState({});
  const [originalProposalSections, setOriginalProposalSections] = useState({});
  const [toast, setToast] = useState(null);

  const traceableTasks = useMemo(
    () => extractTraceableTasks(estimate),
    [estimate]
  );

  const traceableProposalSections = useMemo(
    () => extractTraceableProposalSections(proposal),
    [proposal]
  );

  const currentEstimateSignature = useMemo(
    () =>
      computeEstimateInputSignature({
        submittedRequest,
        reviewItems,
        deliverables,
        checkedDeliverables,
      }),
    [submittedRequest, reviewItems, deliverables, checkedDeliverables]
  );

  const estimateIsStale = useMemo(
    () => isEstimateStale(estimateSignature, currentEstimateSignature),
    [estimateSignature, currentEstimateSignature]
  );

  const currentProposalSignature = useMemo(
    () =>
      computeProposalInputSignature({
        submittedRequest,
        reviewItems,
        deliverables,
        checkedDeliverables,
        estimate,
      }),
    [submittedRequest, reviewItems, deliverables, checkedDeliverables, estimate]
  );

  const proposalIsStale = useMemo(
    () => isProposalStale(proposalSignature, currentProposalSignature),
    [proposalSignature, currentProposalSignature]
  );

  const traceGraph = useMemo(
    () =>
      buildTraceabilityGraph({
        reviewItems,
        deliverables,
        questions,
        tasks: traceableTasks,
        proposalSections: traceableProposalSections,
      }),
    [
      reviewItems,
      deliverables,
      questions,
      traceableTasks,
      traceableProposalSections,
    ]
  );

  const timerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const estimateAbortRef = useRef(null);
  const isEstimatingRef = useRef(false);
  const proposalAbortRef = useRef(null);
  const isGeneratingProposalRef = useRef(false);
  const resultsRef = useRef(null);

  const showToast = useCallback((nextToast) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    setToast(nextToast);
    timerRef.current = window.setTimeout(() => {
      setToast(null);
      timerRef.current = null;
    }, 4500);
  }, []);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (estimateAbortRef.current) {
        estimateAbortRef.current.abort();
      }
      if (proposalAbortRef.current) {
        proposalAbortRef.current.abort();
      }
    };
  }, []);

  // Scroll and focus the results section cleanly once a live result arrives
  useEffect(() => {
    if (status === "success" && analysisResult && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      resultsRef.current.focus({ preventScroll: true });
    }
  }, [status, analysisResult]);

  const copyText = useCallback(
    async (text, { label, emptyMessage, successMessage }) => {
      if (typeof text !== "string" || text.trim().length === 0) {
        showToast({
          title: `Nothing to copy`,
          message: emptyMessage || `There is no ${label} content to copy yet.`,
          variant: "error",
        });
        return false;
      }

      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          throw new Error("Clipboard API unavailable");
        }
        await navigator.clipboard.writeText(text);
        showToast({
          title: `${label} copied`,
          message: successMessage || "Copied to your clipboard.",
          variant: "success",
        });
        return true;
      } catch {
        showToast({
          title: `Could not copy ${label.toLowerCase()}`,
          message:
            "Your browser blocked clipboard access. Please select and copy manually.",
          variant: "error",
        });
        return false;
      }
    },
    [showToast]
  );

  const handleLoadExample = () => {
    if (isSubmittingRef.current) return;
    setRequestText(EXAMPLE_REQUEST);
    setError(null);
    if (status === "error") {
      setStatus(analysisResult ? "success" : "idle");
    }
    showToast({
      title: "Sample request loaded",
      message: "Edit the text or click Analyze Request to send it to the backend API.",
      variant: "success",
    });
  };

  const handleClear = () => {
    if (isSubmittingRef.current) return;
    if (estimateAbortRef.current) {
      estimateAbortRef.current.abort();
      estimateAbortRef.current = null;
    }
    if (proposalAbortRef.current) {
      proposalAbortRef.current.abort();
      proposalAbortRef.current = null;
    }
    isEstimatingRef.current = false;
    isGeneratingProposalRef.current = false;
    setRequestText("");
    setSubmittedRequest("");
    setError(null);
    setAnalysisResult(null);
    setReviewItems([]);
    setDeliverables([]);
    setQuestions([]);
    setCheckedDeliverables({});
    setChangeLog([]);
    setReviewRevision(0);
    setDraftBrief("");
    setEstimate(null);
    setEstimateStatus("idle");
    setEstimateError(null);
    setEstimateSignature("");
    setProposal(null);
    setProposalStatus("idle");
    setProposalError(null);
    setProposalSignature("");
    setEditableProposalSections({});
    setOriginalProposalSections({});
    setStatus("idle");
  };

  const handleChangeText = (value) => {
    setRequestText(value);
    if (error) {
      setError(null);
      if (status === "error") {
        setStatus(analysisResult ? "success" : "idle");
      }
    }
  };

  const handleAnalyze = async () => {
    if (isSubmittingRef.current) return;
    if (requestText.trim().length === 0) return;

    const requestSnapshot = requestText;
    isSubmittingRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStatus("loading");
    setError(null);

    try {
      const data = await analyzeProjectRequest(requestSnapshot, {
        signal: controller.signal,
      });

      if (estimateAbortRef.current) {
        estimateAbortRef.current.abort();
        estimateAbortRef.current = null;
      }
      if (proposalAbortRef.current) {
        proposalAbortRef.current.abort();
        proposalAbortRef.current = null;
      }
      isEstimatingRef.current = false;
      isGeneratingProposalRef.current = false;

      const hydrated = hydrateReviewState(data, requestSnapshot);
      setAnalysisResult(data);
      setSubmittedRequest(requestSnapshot);
      setReviewItems(hydrated.reviewItems);
      setDeliverables(hydrated.deliverables);
      setQuestions(hydrated.questions);
      setCheckedDeliverables(hydrated.checkedDeliverables);
      setChangeLog([]);
      setReviewRevision(0);
      setDraftBrief(data.draftBrief);
      setEstimate(null);
      setEstimateStatus("idle");
      setEstimateError(null);
      setEstimateSignature("");
      setProposal(null);
      setProposalStatus("idle");
      setProposalError(null);
      setProposalSignature("");
      setEditableProposalSections({});
      setOriginalProposalSections({});
      setStatus("success");

      showToast({
        title: "Analysis complete",
        message: "Structured requirements and draft brief are ready below.",
        variant: "success",
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        return;
      }

      setError({
        status: err?.status ?? 0,
        code: err?.code ?? "ERROR",
        message:
          err?.message ||
          "Unable to complete analysis right now. Please try again.",
        retryable: err?.retryable !== false,
      });
      setStatus("error");

      showToast({
        title: "Analysis failed",
        message: err?.message || "Please review the error details and try again.",
        variant: "error",
      });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      isSubmittingRef.current = false;
    }
  };

  const handleMoveClassification = (itemId, targetStatus, userNote = "") => {
    const existingItem = reviewItems.find((item) => item.id === itemId);
    const fromStatus = existingItem?.status;
    const result = moveReviewItem(reviewItems, itemId, targetStatus, userNote);
    if (!result.ok) {
      return result;
    }

    setReviewItems(result.items);
    if (fromStatus && fromStatus !== targetStatus) {
      const nextRevision = reviewRevision + 1;
      setReviewRevision(nextRevision);
      const event = createChangeEvent({
        item: result.movedItem,
        fromStatus,
        toStatus: targetStatus,
        note: result.movedItem.userNote,
        revision: nextRevision,
      });
      setChangeLog((prev) => [...prev, event]);
    }
    const label = CLASSIFICATION_LABELS[targetStatus] || targetStatus;
    showToast({
      title: `Moved to ${label}`,
      message: result.movedItem.isUserCorrected
        ? "Marked as Edited by you. Use Restore AI Classifications to revert."
        : "Restored to original AI classification.",
      variant: "info",
    });
    return result;
  };

  const handleRestoreAiClassifications = () => {
    if (!analysisResult) return;
    const restored = restoreAiReviewState(analysisResult, submittedRequest);
    setReviewItems(restored.reviewItems);
    setDeliverables(restored.deliverables);
    setQuestions(restored.questions);
    setCheckedDeliverables(restored.checkedDeliverables);
    setChangeLog([]);
    setReviewRevision(0);
    showToast({
      title: "AI classifications restored",
      message:
        "Original classifications and checklist states were restored. Your submitted request and edited draft brief were preserved.",
      variant: "info",
    });
  };

  const handleToggleDeliverable = (deliverableId) => {
    setCheckedDeliverables((prev) => ({
      ...prev,
      [deliverableId]: !prev[deliverableId],
    }));
  };

  const handleResetDraftBrief = () => {
    if (!analysisResult) return;
    setDraftBrief(analysisResult.draftBrief);
    showToast({
      title: "Draft reset",
      message: "Restored the original generated project brief.",
      variant: "info",
    });
  };

  const handleGenerateEstimate = async () => {
    if (isEstimatingRef.current || !analysisResult) return;

    const payload = buildEstimatePayload({
      analysisResult,
      submittedRequest,
      reviewItems,
      deliverables,
      checkedDeliverables,
    });
    if (!payload) return;

    const capturedSignature = currentEstimateSignature;
    isEstimatingRef.current = true;
    const controller = new AbortController();
    estimateAbortRef.current = controller;

    setEstimateStatus("loading");
    setEstimateError(null);

    try {
      const result = await generateProjectEstimateRequest(payload, {
        signal: controller.signal,
      });
      setEstimate(result);
      setEstimateSignature(capturedSignature);
      setEstimateStatus("success");

      showToast({
        title: "Estimate ready",
        message: `${result.tasks.length} ${
          result.tasks.length === 1 ? "task" : "tasks"
        } linked into your traceability graph.`,
        variant: "success",
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        return;
      }

      setEstimateError({
        status: err?.status ?? 0,
        code: err?.code ?? "ERROR",
        message:
          err?.message ||
          "Unable to generate project estimate right now. Please try again.",
        retryable: err?.retryable !== false,
      });
      setEstimateStatus("error");

      showToast({
        title: "Estimation failed",
        message: err?.message || "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      if (estimateAbortRef.current === controller) {
        estimateAbortRef.current = null;
      }
      isEstimatingRef.current = false;
    }
  };

  const handleGenerateProposal = async () => {
    if (isGeneratingProposalRef.current || !analysisResult) return;

    const payload = buildProposalPayload({
      analysisResult,
      submittedRequest,
      reviewItems,
      deliverables,
      questions,
      checkedDeliverables,
      estimate,
    });
    if (!payload) return;

    const capturedSignature = currentProposalSignature;
    isGeneratingProposalRef.current = true;
    const controller = new AbortController();
    proposalAbortRef.current = controller;

    setProposalStatus("loading");
    setProposalError(null);

    try {
      const result = await generateProjectProposalRequest(payload, {
        signal: controller.signal,
      });
      const sections = hydrateEditableProposal(result);
      setProposal(result);
      setOriginalProposalSections(sections);
      setEditableProposalSections(sections);
      setProposalSignature(capturedSignature);
      setProposalStatus("success");

      showToast({
        title: "Proposal generated",
        message: "12-section Proposal & SOW is ready to review, edit, and copy.",
        variant: "success",
      });
    } catch (err) {
      if (err?.name === "AbortError") {
        return;
      }

      setProposalError({
        status: err?.status ?? 0,
        code: err?.code ?? "ERROR",
        message:
          err?.message ||
          "Unable to generate the proposal right now. Please try again.",
        retryable: err?.retryable !== false,
      });
      setProposalStatus("error");

      showToast({
        title: "Proposal generation failed",
        message: err?.message || "Please try again in a moment.",
        variant: "error",
      });
    } finally {
      if (proposalAbortRef.current === controller) {
        proposalAbortRef.current = null;
      }
      isGeneratingProposalRef.current = false;
    }
  };

  const handleChangeProposalSection = (key, value) => {
    setEditableProposalSections((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleResetProposalSection = (key) => {
    setEditableProposalSections((prev) => ({
      ...prev,
      [key]: originalProposalSections[key] ?? "",
    }));
    showToast({
      title: "Section reset",
      message: "Restored this section to the generated AI draft.",
      variant: "info",
    });
  };

  const handleResetAllProposalEdits = () => {
    setEditableProposalSections({ ...originalProposalSections });
    showToast({
      title: "Proposal edits reset",
      message: "All sections restored to the generated AI draft.",
      variant: "info",
    });
  };

  const handleCopyProposal = () =>
    copyText(
      formatProposalForCopy(
        editableProposalSections,
        proposal?.projectOverview?.projectTitle || analysisResult?.projectTitle || ""
      ),
      {
        label: "Proposal",
        emptyMessage: "Generate a proposal first before copying.",
        successMessage: "Copied full 12-section Proposal & SOW with your latest edits.",
      }
    );

  const handleCopyBrief = () =>
    copyText(formatBriefForCopy(draftBrief), {
      label: "Brief",
      emptyMessage: "The draft brief is empty. Add text before copying.",
      successMessage: "Ready to paste into Notion, Google Docs, or email.",
    });

  const handleCopyChecklist = () =>
    copyText(formatChecklistForCopy(deliverables, checkedDeliverables), {
      label: "Checklist",
      emptyMessage: "There are no deliverables to copy yet.",
      successMessage: "Copied deliverables with your current check states.",
    });

  const handleCopyQuestions = () =>
    copyText(
      formatQuestionsForCopy(
        questions.length > 0 ? questions : analysisResult?.clientQuestions || []
      ),
      {
        label: "Questions",
        emptyMessage: "There are no client questions to copy yet.",
        successMessage: "Copied numbered client questions with priority and context.",
      }
    );

  return (
    <div className="min-h-screen bg-white text-midnight">
      <Navbar />
      <main>
        <Hero />
        <Workspace
          requestText={requestText}
          status={status}
          error={error}
          onChangeText={handleChangeText}
          onLoadExample={handleLoadExample}
          onClear={handleClear}
          onAnalyze={handleAnalyze}
          onRetry={handleAnalyze}
        />
        <AnalysisResults
          result={analysisResult}
          submittedRequest={submittedRequest}
          reviewItems={reviewItems}
          deliverables={deliverables}
          questions={questions}
          traceGraph={traceGraph}
          changeLog={changeLog}
          estimate={estimate}
          estimateStatus={estimateStatus}
          estimateError={estimateError}
          estimateIsStale={estimateIsStale}
          onGenerateEstimate={handleGenerateEstimate}
          proposal={proposal}
          proposalStatus={proposalStatus}
          proposalError={proposalError}
          proposalIsStale={proposalIsStale}
          editableProposalSections={editableProposalSections}
          originalProposalSections={originalProposalSections}
          onChangeProposalSection={handleChangeProposalSection}
          onResetProposalSection={handleResetProposalSection}
          onResetAllProposalEdits={handleResetAllProposalEdits}
          onGenerateProposal={handleGenerateProposal}
          onCopyProposal={handleCopyProposal}
          draftBrief={draftBrief}
          checkedDeliverables={checkedDeliverables}
          onChangeDraftBrief={setDraftBrief}
          onResetDraftBrief={handleResetDraftBrief}
          onMoveClassification={handleMoveClassification}
          onRestoreAiClassifications={handleRestoreAiClassifications}
          onToggleDeliverable={handleToggleDeliverable}
          onCopyBrief={handleCopyBrief}
          onCopyChecklist={handleCopyChecklist}
          onCopyQuestions={handleCopyQuestions}
          sectionRef={resultsRef}
        />
        <Features />
        <ProductPreview />
      </main>
      <Footer />
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  CLASSIFICATION_LABELS,
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
  hydrateReviewState,
  moveReviewItem,
  restoreAiReviewState,
} from "./utils/analysisReview.js";

export default function App() {
  const [requestText, setRequestText] = useState("");
  const [submittedRequest, setSubmittedRequest] = useState("");
  const [status, setStatus] = useState("idle"); // "idle" | "loading" | "success" | "error"
  const [error, setError] = useState(null);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [reviewItems, setReviewItems] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [checkedDeliverables, setCheckedDeliverables] = useState({});
  const [draftBrief, setDraftBrief] = useState("");
  const [toast, setToast] = useState(null);

  const timerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const isSubmittingRef = useRef(false);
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
    setRequestText("");
    setSubmittedRequest("");
    setError(null);
    setAnalysisResult(null);
    setReviewItems([]);
    setDeliverables([]);
    setCheckedDeliverables({});
    setDraftBrief("");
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

      const hydrated = hydrateReviewState(data);
      setAnalysisResult(data);
      setSubmittedRequest(requestSnapshot);
      setReviewItems(hydrated.reviewItems);
      setDeliverables(hydrated.deliverables);
      setCheckedDeliverables(hydrated.checkedDeliverables);
      setDraftBrief(data.draftBrief);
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
    const result = moveReviewItem(reviewItems, itemId, targetStatus, userNote);
    if (!result.ok) {
      return result;
    }

    setReviewItems(result.items);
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
    const restored = restoreAiReviewState(analysisResult);
    setReviewItems(restored.reviewItems);
    setDeliverables(restored.deliverables);
    setCheckedDeliverables(restored.checkedDeliverables);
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
      formatQuestionsForCopy(analysisResult?.clientQuestions || []),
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

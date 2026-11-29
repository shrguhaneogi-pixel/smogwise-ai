"use client";

import { Dialog } from "radix-ui";
import { ArrowUpRight, Clipboard, ClipboardCheck, Home, ListChecks, Moon, Share2, Sun, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { BUDGETS, COMMUTES, GUIDANCE, PERIODS } from "@/lib/constants";
import type { Period, Place, Plan, Profile } from "@/lib/schemas";

const PERIOD_ICONS = { morning: Sun, afternoon: Home, evening: Moon };
const PLAN_LABELS = { ai: "AI-personalized", rules: "Rule-based plan", demo: "Example plan" };

function shareText(plan: Plan, place: Place, profile: Profile) {
  const date = plan.localDate && plan.source !== "demo" ? ` · ${plan.localDate}` : "";
  const badge = plan.source === "demo" ? "Illustrative example" : PLAN_LABELS[plan.source];
  const forecast = plan.forecastStatus === "fresh" ? "Uses modeled US AQI. Check local advisories." :
    plan.forecastStatus === "demo" ? "Uses illustrative air quality data." : "General guidance while a fresh forecast is unavailable.";
  const sensitive = profile.children && profile.olderAdults
    ? " · includes children and older adults"
    : profile.children
      ? " · includes children"
      : profile.olderAdults
        ? " · includes older adults"
        : "";
  const household = `Household of ${profile.householdSize}${sensitive} · ${COMMUTES[profile.commute]} · ${BUDGETS[profile.budget]}`;
  return [
    `SmogWise AI · ${place.name}, ${place.country}${date}`,
    `${badge}. ${forecast}`,
    household,
    plan.note,
    ...Object.entries(PERIODS).flatMap(([period, label]) => plan.actions
      .filter((action) => action.period === period)
      .map((action) => `${label} · ${action.when}\n${action.what}\nWhy: ${action.why}\n${action.kind === "exposure" ? "Exposure" : "Emissions"} impact: ${action.impact}\nSource: ${GUIDANCE[action.source].url}`)),
  ].join("\n\n");
}

export function PlanCard({ plan, place, profile, outdatedReason, generating, checkingForecast, checkShareDate }: {
  plan: Plan | null;
  place: Place;
  profile: Profile;
  outdatedReason?: string;
  generating: boolean;
  checkingForecast: boolean;
  checkShareDate: () => boolean;
}) {
  const [sharedPlan, setSharedPlan] = useState<Plan | null>(null);
  const [feedbackState, setFeedbackState] = useState<{ plan: Plan | null; message: string }>({ plan: null, message: "" });
  const returnFocus = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const shareOpen = !!plan && sharedPlan === plan && !outdatedReason;
  const canShare = !!plan && !outdatedReason && !generating && !checkingForecast;
  const feedback = !outdatedReason && feedbackState.plan === plan ? feedbackState.message : "";
  const text = plan && canShare ? shareText(plan, place, profile) : "";

  function setFeedback(message: string) {
    setFeedbackState({ plan, message });
  }

  function openShare() {
    if (!shareOpen) returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSharedPlan(plan);
  }

  async function copy() {
    if (!canShare || !checkShareDate()) return;
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("Plan copied.");
    } catch {
      setFeedback("Select and copy the text below.");
      openShare();
    }
  }

  async function share() {
    if (!canShare || !checkShareDate()) return;
    if (!navigator.share) {
      setFeedback("");
      openShare();
      return;
    }
    try {
      await navigator.share({ title: "SmogWise AI clean-air action plan", text });
      setFeedback("Plan shared.");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) openShare();
    }
  }

  return (
    <section className="panel plan-card" id="action-plan" aria-labelledby="plan-heading">
      <div className="plan-heading">
        <div className="plan-heading-text">
          <div className="panel-heading">
            <h2 id="plan-heading" ref={heading} tabIndex={-1}>Your daily action plan</h2>
            {plan && <span className={`badge${plan.source === "ai" ? "" : " badge--muted"}`}>{PLAN_LABELS[plan.source]}</span>}
          </div>
          <p className="section-description">
            {plan ? `Household of ${profile.householdSize} · ${COMMUTES[profile.commute]} · ${BUDGETS[profile.budget]}` : "A personalized morning, afternoon and evening routine."}
          </p>
        </div>
        {plan && (
          <div className="share-actions">
            <Button variant="outline" onClick={share} disabled={!canShare}><Share2 aria-hidden="true" size={16} /> Share plan</Button>
            <Button variant="outline" onClick={copy} disabled={!canShare}><Clipboard aria-hidden="true" size={16} /> Copy plan</Button>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">{generating ? "Generating your action plan." : plan && !outdatedReason ? `${PLAN_LABELS[plan.source]} ready.` : ""}</p>
      {feedback && !shareOpen && <p className="plan-feedback" role="status"><ClipboardCheck aria-hidden="true" size={16} /> {feedback}</p>}
      {outdatedReason && <p className="plan-note plan-outdated" role="status">{outdatedReason} Generate a new plan before sharing or copying.</p>}
      {plan ? (
        <>
          {plan.forecastStatus === "unavailable" || plan.forecastStatus === "stale" ? <p className="plan-note">A fresh forecast is unavailable. This plan uses general guidance.</p> : null}
          <p className="plan-note">{plan.note}</p>
          <div className="periods" aria-busy={generating}>
            {(Object.keys(PERIODS) as Period[]).map((period) => {
              const Icon = PERIOD_ICONS[period];
              return (
                <section className="period-row" key={period} aria-labelledby={`period-${period}`}>
                  <div className="period-label"><Icon aria-hidden="true" size={29} /><h3 id={`period-${period}`}>{PERIODS[period]}</h3></div>
                  <ul className="period-actions">
                    {plan.actions.filter((action) => action.period === period).map((action) => (
                      <li key={`${action.id}:${action.when}`}>
                        <div className="action-main"><p className="action-time">{action.when}</p><h4>{action.what}</h4></div>
                        <div className="action-why"><strong>Why</strong><p>{action.why}</p></div>
                        <div className="action-impact"><strong>{action.kind === "exposure" ? "Exposure impact" : "Emissions impact"}</strong><p>{action.impact}</p><a href={GUIDANCE[action.source].url}>{GUIDANCE[action.source].label} <ArrowUpRight aria-hidden="true" size={12} /></a></div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      ) : <div className="plan-empty"><ListChecks aria-hidden="true" size={32} /><p>{generating ? "Building your clean-air routine…" : "Set your profile and generate a plan to see what to do today."}</p></div>}
      <Dialog.Root open={shareOpen} onOpenChange={(open) => { if (!open) setSharedPlan(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog-panel" onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = returnFocus.current;
            if (trigger?.isConnected && !trigger.matches(":disabled")) trigger.focus();
            else heading.current?.focus();
          }}>
            <div className="dialog-heading">
              <Dialog.Title>Share your action plan</Dialog.Title>
              <Dialog.Close asChild><Button variant="plain" aria-label="Close share dialog"><X aria-hidden="true" size={20} /></Button></Dialog.Close>
            </div>
            <Dialog.Description>Copy this text to share with your household or community.</Dialog.Description>
            <p className={feedback ? "plan-feedback dialog-feedback" : "sr-only"} role="status">{shareOpen ? feedback : ""}</p>
            <textarea className="share-text" value={text} readOnly spellCheck={false} disabled={!canShare} aria-label="Shareable plan text" rows={8} onFocus={(event) => event.currentTarget.select()} />
            <Button onClick={copy} disabled={!canShare}><Clipboard aria-hidden="true" size={16} /> Copy text</Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}

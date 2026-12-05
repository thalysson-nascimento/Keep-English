"use client";

import { ChevronLeft, ChevronRight, Flame, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/shared/i18n/locale-provider";
import { requestApiJson } from "@/shared/lib/api-client";
import {
  homeActivitySchema,
  type HomeActivityData,
} from "../application/home-activity.schema";
import {
  firstCalendarMonth,
  getCalendarDays,
  shiftCalendarMonth,
} from "../domain/activity-calendar";
import { getDateKey } from "../domain/home-date";
import styles from "./activity-calendar-sheet.module.css";

interface ActivityCalendarSheetProps {
  streak: number;
  onClose: () => void;
}

export function ActivityCalendarSheet({
  streak,
  onClose,
}: ActivityCalendarSheetProps) {
  const { locale, t } = useI18n();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const [month, setMonth] = useState(() => getDateKey(new Date()).slice(0, 7));
  const [data, setData] = useState<HomeActivityData | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void requestApiJson(
      `/api/home/activity?month=${month}`,
      homeActivitySchema,
      {
        cache: "no-store",
        signal: controller.signal,
      },
    )
      .then((result) => {
        setData(result);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [month, retry]);

  function changeMonth(offset: number) {
    setFailed(false);
    setMonth((current) => shiftCalendarMonth(current, offset));
  }

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T12:00:00Z`));
  const weekdays = Array.from(
    { length: 7 },
    (_, day) => new Date(Date.UTC(2026, 10, 1 + day)),
  );
  const activeDays = new Set(data?.month === month ? data.activeDays : []);
  const loading = data?.month !== month && !failed;
  const today = data?.today ?? getDateKey(new Date());

  return (
    <dialog
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-description`}
      className={styles.sheet}
      data-closing={closing}
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        setClosing(true);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setClosing(true);
      }}
      onAnimationEnd={(event) => {
        if (closing && event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.content}>
        <div className={styles.handle} aria-hidden="true" />
        <button
          autoFocus
          className={styles.close}
          onClick={() => setClosing(true)}
          type="button"
          aria-label={t("activity.close")}
        >
          <X aria-hidden="true" size={23} />
        </button>
        <div className={styles.heading}>
          <span className={styles.eyebrow}>{t("activity.eyebrow")}</span>
          <h2 id={titleId}>{t("activity.title")}</h2>
          <p id={`${titleId}-description`}>{t("activity.description")}</p>
        </div>
        <div className={styles.streak}>
          <Flame className={styles.heroFlame} aria-hidden="true" />
          <div>
            <strong>{streak}</strong>
            <span>{t(streak === 1 ? "activity.day" : "activity.days")}</span>
          </div>
          <p>{t("activity.keepGoing")}</p>
        </div>
        <section
          className={styles.calendar}
          aria-label={t("activity.calendar")}
        >
          <div className={styles.monthNavigation}>
            <button
              aria-label={t("activity.previous")}
              disabled={month <= firstCalendarMonth}
              onClick={() => changeMonth(-1)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={22} />
            </button>
            <h3 aria-live="polite">{monthLabel}</h3>
            <button
              aria-label={t("activity.next")}
              disabled={month >= today.slice(0, 7)}
              onClick={() => changeMonth(1)}
              type="button"
            >
              <ChevronRight aria-hidden="true" size={22} />
            </button>
          </div>
          <div className={styles.weekdays} aria-hidden="true">
            {weekdays.map((date) => (
              <abbr
                key={date.getUTCDay()}
                title={new Intl.DateTimeFormat(locale, {
                  weekday: "long",
                  timeZone: "UTC",
                }).format(date)}
              >
                {new Intl.DateTimeFormat(locale, {
                  weekday: "narrow",
                  timeZone: "UTC",
                }).format(date)}
              </abbr>
            ))}
          </div>
          {failed ? (
            <div className={styles.feedback} role="alert">
              <p>{t("activity.error")}</p>
              <button
                onClick={() => {
                  setFailed(false);
                  setRetry((value) => value + 1);
                }}
                type="button"
              >
                {t("common.retry")}
              </button>
            </div>
          ) : (
            <div aria-busy={loading}>
              {loading && (
                <p className={styles.loading} role="status">
                  {t("common.loading")}
                </p>
              )}
              <ol className={styles.days} data-loading={loading}>
                {getCalendarDays(month).map((date, index) => {
                  if (!date)
                    return <li key={`empty-${index}`} aria-hidden="true" />;
                  const active = activeDays.has(date);
                  const label = new Intl.DateTimeFormat(locale, {
                    dateStyle: "full",
                    timeZone: "UTC",
                  }).format(new Date(`${date}T12:00:00Z`));
                  return (
                    <li
                      key={date}
                      data-active={active}
                      data-future={date > today}
                      data-today={date === today}
                    >
                      <time
                        dateTime={date}
                        aria-label={`${label}${active ? `, ${t("activity.activeDay")}` : ""}`}
                        aria-current={date === today ? "date" : undefined}
                      >
                        {active && (
                          <Flame
                            className={styles.dayFlame}
                            aria-hidden="true"
                          />
                        )}
                        <span>{Number(date.slice(-2))}</span>
                      </time>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <div className={styles.legend}>
            <Flame aria-hidden="true" size={18} />
            <span>{t("activity.legend")}</span>
          </div>
        </section>
        <p className={styles.footer}>{t("activity.footer")}</p>
      </div>
    </dialog>
  );
}

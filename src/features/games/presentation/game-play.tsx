"use client";

import { Check, Flame, Star, Volume2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  type FormEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  playCorrectAnswerSound,
  playWrongAnswerSound,
  speakTestWord,
} from "@/features/tests/infrastructure/test-audio";
import { useI18n } from "@/shared/i18n/locale-provider";
import {
  notifyAccountDataChanged,
  requestApiJson,
} from "@/shared/lib/api-client";
import {
  gameLevelResultSchema,
  type GameLevelResult,
} from "../application/games-api.schema";
import { findGame } from "../domain/game-catalog";
import {
  type GameAnswer,
  isCorrectAnswer,
  levelSizes,
} from "../domain/game-rules";
import { buildQuestions, type GameQuestion } from "../domain/game-session";
import { useGoBack } from "./games-back-button";
import { getWordImage } from "./game-text";
import styles from "./game-play.module.css";

type Finished = Extract<GameLevelResult, { status: "ok" }>;

const noSubscription = () => () => undefined;

function Sentence({ text, answer }: { text: string; answer?: string }) {
  const [before, after] = text.split("___");
  return (
    <p className={styles.sentence}>
      {before}
      <span className={styles.blank} data-filled={answer ? true : undefined}>
        {answer ?? "____"}
      </span>
      {after}
    </p>
  );
}

function ResultScreen({
  gameId,
  level,
  result,
  onRetry,
}: {
  gameId: string;
  level: number;
  result: Finished;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  const goBack = useGoBack(`/jogos/${gameId}`);
  const hasNext = result.nextUnlocked && level < levelSizes.length;
  return (
    <section aria-live="polite" className={styles.result}>
      <div className={styles.resultStars}>
        {[1, 2, 3].map((value) => (
          <Star
            aria-hidden="true"
            data-earned={result.stars >= value || undefined}
            key={value}
            size={value === 2 ? 76 : 58}
          />
        ))}
      </div>
      <h1>{t("games.result.title", { level })}</h1>
      <p className={styles.resultScore}>
        {t("games.result.score", { score: result.score, total: result.total })}
      </p>
      <p className={styles.resultXp}>
        {result.earnedXp > 0
          ? t("games.result.xp", { xp: result.earnedXp })
          : t("games.result.noXp")}
      </p>
      <p className={styles.resultHint}>
        {result.stars === 3
          ? t("games.result.perfect")
          : t("games.result.needPerfect")}
      </p>
      <div className={styles.resultActions}>
        {hasNext && (
          <Link
            className={styles.primary}
            href={`/jogar/${gameId}/${level + 1}`}
            replace
          >
            {t("games.result.next")}
          </Link>
        )}
        <button
          className={hasNext ? styles.secondary : styles.primary}
          onClick={onRetry}
          type="button"
        >
          {t("games.result.retry")}
        </button>
        <button className={styles.secondary} onClick={goBack} type="button">
          {t("games.result.levels")}
        </button>
      </div>
    </section>
  );
}

export function GamePlay({ gameId, level }: { gameId: string; level: number }) {
  const { t } = useI18n();
  // Leaving the game returns to the levels screen beneath it in the history.
  const goBack = useGoBack(`/jogos/${gameId}`);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const closeLeaveDialog = () => leaveDialog.current?.close();
  // The round is shuffled in the browser only, so server HTML never mismatches.
  const isClient = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<boolean | null>(null);
  const [answers, setAnswers] = useState<GameAnswer[]>([]);
  const [combo, setCombo] = useState(0);
  const [phase, setPhase] = useState<"playing" | "saving" | "error">("playing");
  const [result, setResult] = useState<Finished | null>(null);
  const game = findGame(gameId);
  const questions = useMemo(
    () => (game ? buildQuestions(game, level, seed + attempt) : []),
    [game, level, seed, attempt],
  );
  const question: GameQuestion | undefined = questions[index];

  if (!game || !isClient || !question) return <div className={styles.shell} />;

  const answer = question.type === "choice" ? picked : input;

  async function save(finalAnswers: GameAnswer[]) {
    setPhase("saving");
    try {
      const saved = await requestApiJson(
        `/api/games/${gameId}/levels/${level}`,
        gameLevelResultSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: finalAnswers }),
        },
      );
      if (saved.status !== "ok") throw new Error(saved.status);
      setResult(saved);
      setPhase("playing");
      notifyAccountDataChanged();
    } catch {
      setPhase("error");
    }
  }

  function check(event: FormEvent) {
    event.preventDefault();
    if (!question || feedback !== null || !answer?.trim()) return;
    const correct = isCorrectAnswer(question.word, answer);
    setFeedback(correct);
    setAnswers((current) => [...current, { wordId: question.word.id, answer }]);
    setCombo((current) => (correct ? current + 1 : 0));
    const sound = correct ? playCorrectAnswerSound() : playWrongAnswerSound();
    void sound.then(() => speakTestWord(question.word.en));
  }

  function next() {
    const following = questions[index + 1];
    if (!following) {
      void save(answers);
      return;
    }
    setIndex(index + 1);
    setInput("");
    setPicked(null);
    setFeedback(null);
    if (following.type === "listen") speakTestWord(following.word.en);
  }

  function restart() {
    setAttempt((current) => current + 1);
    setIndex(0);
    setInput("");
    setPicked(null);
    setFeedback(null);
    setAnswers([]);
    setCombo(0);
    setResult(null);
    setPhase("playing");
  }

  if (result)
    return (
      <div className={styles.shell}>
        <ResultScreen
          gameId={gameId}
          level={level}
          onRetry={restart}
          result={result}
        />
      </div>
    );

  const progress = Math.round(
    ((index + (feedback === null ? 0 : 1)) / questions.length) * 100,
  );
  const prompt =
    question.type === "choice"
      ? t("games.choicePrompt")
      : question.type === "type"
        ? `${t("games.typePrompt")} ${question.word.pt}`
        : t("games.listenPrompt");

  return (
    <form className={styles.shell} onSubmit={check}>
      {feedback !== null && (
        <div
          aria-live={feedback ? "polite" : "assertive"}
          className={styles.feedback}
          data-state={feedback ? "right" : "wrong"}
          role={feedback ? "status" : "alert"}
        >
          {feedback ? (
            <strong>
              <Check aria-hidden="true" size={22} /> {t("games.correct")}
            </strong>
          ) : (
            <>
              <strong>{t("games.wrong")}</strong>
              <span>
                {question.word.en} · {question.word.pt}
              </span>
            </>
          )}
        </div>
      )}
      <header className={styles.top}>
        <button
          aria-label={t("games.close")}
          className={styles.close}
          onClick={() => leaveDialog.current?.showModal()}
          type="button"
        >
          <X aria-hidden="true" size={24} />
        </button>
        <dialog
          aria-describedby="leave-game-text"
          aria-labelledby="leave-game-title"
          className={styles.leaveDialog}
          ref={leaveDialog}
        >
          <button
            aria-label={t("games.leave.dismiss")}
            className={styles.dialogClose}
            onClick={closeLeaveDialog}
            type="button"
          >
            <X aria-hidden="true" size={22} />
          </button>
          <h2 id="leave-game-title">{t("games.leave.title")}</h2>
          <p id="leave-game-text">{t("games.leave.text")}</p>
          <div className={styles.dialogActions}>
            <button
              autoFocus
              className={styles.dialogCancel}
              onClick={closeLeaveDialog}
              type="button"
            >
              {t("common.cancel")}
            </button>
            <button
              className={styles.dialogLeave}
              onClick={goBack}
              type="button"
            >
              {t("games.leave.confirm")}
            </button>
          </div>
        </dialog>
        <div
          aria-label={t("games.progress", {
            current: index + 1,
            total: questions.length,
          })}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          className={styles.progress}
          role="progressbar"
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        {combo >= 2 && (
          <span className={styles.combo}>
            <Flame aria-hidden="true" size={16} />
            {t("games.combo", { count: combo })}
          </span>
        )}
      </header>

      <div className={styles.stage} key={`${attempt}-${index}`}>
        <h1 className={styles.prompt}>{prompt}</h1>
        {question.type === "listen" ? (
          <button
            aria-label={t("games.listen")}
            className={styles.speaker}
            onClick={() => speakTestWord(question.word.en)}
            type="button"
          >
            <Volume2 aria-hidden="true" size={56} />
          </button>
        ) : (
          <span className={styles.pictureDisc}>
            <Image
              alt=""
              className={styles.picture}
              height={200}
              priority
              src={getWordImage(gameId, question.word.id)}
              unoptimized
              width={200}
            />
          </span>
        )}
        {question.type !== "listen" && (
          <Sentence
            answer={feedback === null ? undefined : question.word.en}
            text={question.word.sentence}
          />
        )}

        {question.type === "choice" ? (
          <div className={styles.options}>
            {question.options.map((option) => (
              <button
                aria-pressed={picked === option}
                className={styles.option}
                data-state={
                  feedback === null
                    ? undefined
                    : option === question.word.en
                      ? "right"
                      : option === picked
                        ? "wrong"
                        : undefined
                }
                disabled={feedback !== null}
                key={option}
                onClick={() => setPicked(option)}
                type="button"
              >
                {option}
              </button>
            ))}
          </div>
        ) : (
          <input
            aria-label={t("games.answerPlaceholder")}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            autoFocus
            className={styles.input}
            data-state={
              feedback === null ? undefined : feedback ? "right" : "wrong"
            }
            maxLength={40}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t("games.answerPlaceholder")}
            readOnly={feedback !== null}
            spellCheck={false}
            value={input}
          />
        )}
      </div>

      <footer
        className={styles.footer}
        data-state={
          feedback === null ? undefined : feedback ? "right" : "wrong"
        }
      >
        {phase === "error" && (
          <p className={styles.saveError} role="alert">
            {t("games.saveFailed")}
          </p>
        )}
        {feedback === null ? (
          <button
            className={styles.primary}
            disabled={!answer?.trim()}
            type="submit"
          >
            {t("games.check")}
          </button>
        ) : (
          <button
            className={styles.primary}
            disabled={phase === "saving"}
            onClick={() => (phase === "error" ? void save(answers) : next())}
            type="button"
          >
            {phase === "saving"
              ? t("games.saving")
              : phase === "error"
                ? t("games.retry")
                : t("games.continue")}
          </button>
        )}
      </footer>
    </form>
  );
}

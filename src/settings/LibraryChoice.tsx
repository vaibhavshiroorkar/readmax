// The opening screen after choosing an account, when this device and the
// account both hold a library (docs/superpowers/specs/
// 2026-12-22-sign-in-choice-design.md). It fills the Account page.
import { useState } from "react";
import type { Choice } from "../sync/join";
import type { Question } from "../sync/switchAccount";
import { Section } from "./Section";

export const count = (n: number, one: string) =>
  `${n} ${one}${n === 1 ? "" : "s"}`;

/** "Its other 105 books stay there." Empty when there are none. */
function others(n: number, whose: string, where: string): string {
  if (n === 0) return "";
  return n === 1
    ? ` ${whose} other book ${where.replace("stay", "stays").replace(" do ", " does ").replace(" are ", " is ")}.`
    : ` ${whose} other ${n} books ${where}.`;
}

function options(q: Question): Record<Choice, { label: string; hint: string }> {
  return {
    combine: {
      label: "Combine both",
      hint: `Everything ends up on this device and in the account.${q.both ? " Books on both are kept once." : ""}`,
    },
    mine: {
      label: "Use this device's library",
      hint: `What is on this device is saved to the account.${others(q.there - q.both, "Its", "stay there and do not come here")}`,
    },
    theirs: {
      label: "Use the account's library",
      hint: `What is in the account comes here.${others(q.here - q.both, "Your", "stay on this device and are not uploaded")}`,
    },
  };
}

function onlyChoice(q: Question): string | null {
  if (q.choices.length > 1) return null;
  return q.choices[0] === "theirs"
    ? `This device is set to Get only in ${q.email}, so it can only use the account's library.`
    : `This device is set to Send only in ${q.email}, so it can only use its own library.`;
}

export function LibraryChoice({
  question,
  onAnswer,
}: {
  question: Question;
  /** Null: Cancel. */
  onAnswer(choice: Choice | null): void;
}) {
  const [picked, setPicked] = useState(question.choices[0]);
  const text = options(question);
  const only = onlyChoice(question);
  const counts = [
    ["This device", count(question.here, "book")],
    [
      question.email,
      `${count(question.there, "book")}, from ${count(Math.max(question.devices, 1), "device")}`,
    ],
    ["On both", count(question.both, "book")],
  ];
  return (
    <section className="library-choice" aria-labelledby="library-choice-title">
      <h2 id="library-choice-title">Which library do you want to use?</h2>
      <p>{question.email} already has one.</p>
      <Section>
        <dl className="library-choice-counts">
          {counts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      {only && <p>{only}</p>}
      <Section>
        <div role="radiogroup" aria-labelledby="library-choice-title">
          {question.choices.map((c) => (
            <label key={c} className="library-choice-option">
              <input
                type="radio"
                name="library-choice"
                checked={c === picked}
                onChange={() => setPicked(c)}
              />
              <span>
                {text[c].label}
                {c === "combine" && <em>Recommended</em>}
                <small>{text[c].hint}</small>
              </span>
            </label>
          ))}
        </div>
      </Section>
      <p>
        Nothing is deleted on either side. For a book on both, the most recent
        reading place is kept.
      </p>
      <div className="library-choice-actions">
        <button className="settings-primary" onClick={() => onAnswer(picked)}>
          Continue
        </button>
        <button className="settings-link" onClick={() => onAnswer(null)}>
          Cancel
        </button>
      </div>
    </section>
  );
}

import { ArrowRight, Clock, Droplet } from "lucide-react";
import { AppLink } from "./app-link";
import styles from "./app-invitation.module.css";

// A fixed excerpt from a fresh Port Alder account. Keep the research page
// independent of the simulation service and of any saved votes on this device.
const counts = [
  ["You", 0], ["Delegates", 7], ["District rep", 12], ["Abstained", 0], ["Uncast", 0],
] as const;

const measures = [
  { label: "A", title: "Senior property tax freeze", vote: "Yes", delegate: "Carmen Underhill" },
  { label: "B", title: "Half-cent sales tax increase", vote: "Yes", delegate: "Nadia Laurent" },
  { label: "C", title: "Sister-city grant for Amazon amphibian habitat", vote: "No", delegate: "Daria Quispe" },
];

function SampleBallot() {
  return (
    <div className={styles.ballot}>
      <div className={styles.masthead}>
        <span className={styles.drop}><Droplet size={17} aria-hidden fill="currentColor" /></span>
        <span className="font-story-serif">Liquid</span>
        <span className={styles.label}>Port Alder · Preview</span>
      </div>
      <div className={styles.sheet}>
        <div className={styles.row}>
          <h3 className="font-story-serif">My Ballot</h3>
          <span className={styles.deadline}><Clock aria-hidden size={14} /> Next deadline in 6 days</span>
        </div>
        <div className={styles.coverage}>
          <p>If voting closed now <span>19 personal votes</span></p>
          <dl>
            {counts.map(([source, count]) => (
              <div key={source}>
                <dt>{source}</dt>
                <dd className="font-story-serif">{count}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ul>
          {measures.map(({ label, title, vote, delegate }) => (
            <li key={label}>
              <div className={styles.label}>Measure {label}</div>
              <p className="font-story-serif">{title}</p>
              <div className={styles.receipt}>
                <span className={vote === "Yes" ? styles.yes : styles.no}>{vote}</span>
                <span className={styles.delegate}>Delegate</span>
                {delegate}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function AppInvitation({ preview }: { preview: boolean }) {
  if (!preview) {
    return (
      <aside id="app" className={styles.closing} aria-labelledby="app-title">
        <h3 id="app-title" className="font-story-serif">Would you use it?</h3>
        <p className="font-story-serif">
          One cost I haven’t measured is the time it takes to choose a stand-in.
          Try picking someone for your whole ballot in Port Alder. Would you spend
          a few more minutes finding someone else for taxes or housing?
        </p>
        <AppLink className={styles.launch}>Try the voting app <ArrowRight aria-hidden size={18} /></AppLink>
      </aside>
    );
  }
  return (
    <aside id="ballot-preview" className={styles.preview} aria-labelledby="preview-title">
      <h2 id="preview-title" className="font-story-serif">What would your ballot look like?</h2>
      <p className="font-story-serif">
        In the simulated city of Port Alder, your delegate has voted Yes on a
        property tax freeze. What if you’d vote No?
      </p>
      <div className={styles.frame}>
        <SampleBallot />
        <div className={styles.actions}>
          <AppLink className={styles.launch}>Try liquid democracy <ArrowRight aria-hidden size={18} /></AppLink>
          <p>Start with four guided exercises or skip straight to My Ballot.</p>
        </div>
      </div>
      <small className={styles.note}>The people and votes are fictional. The app routes each vote using the delegates you choose.</small>
    </aside>
  );
}

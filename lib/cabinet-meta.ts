/** The trophy cabinet's shelves. Shared by the 3D cabinet, the flat one and the server. */
export type SlotKind = "pots" | "boot" | "assist" | "potw" | "motm" | "hattrick" | "maestro" | "gotw" | "aotw" | "milestone" | "weak" | "nyunda";

export type CabinetItem = {
  /** second line on the engraved plate */
  plaque: string;
  title: string;
  note: string;
  share?: { url: string; file: string };
  href?: string;
  /** a result this device may not have opened yet */
  seal?: string | null;
};
export type CabinetSlot = { kind: SlotKind; items: CabinetItem[] };

/** Top shelf first. */
export const SHELVES: SlotKind[][] = [["pots"], ["boot", "assist"], ["potw"], ["motm", "hattrick", "maestro"], ["gotw", "aotw", "milestone"], ["weak", "nyunda"]];

export const SLOT: Record<SlotKind, { title: string; label: string; icon: string; tone: string; /** what an empty space says when tapped */ none: string }> = {
  pots: { title: "Player of the Season", label: "Player of the Season", icon: "crown", tone: "#a78bfa", none: "The top shelf is waiting." },
  boot: { title: "Golden Boot", label: "Golden Boot", icon: "cleat", tone: "#f2c464", none: "No Golden Boot yet. Shoot more." },
  assist: { title: "Playmaker", label: "Playmaker", icon: "assist", tone: "#c4b5fd", none: "No Playmaker yet. Pass more." },
  potw: { title: "Player of the Week", label: "Player of the Week", icon: "trophy", tone: "#ddb168", none: "No Player of the Week yet." },
  motm: { title: "Man of the Match", label: "MOTM", icon: "star", tone: "#8ab4ff", none: "No Man of the Match yet." },
  hattrick: { title: "Hattrick", label: "Hattrick", icon: "hat3", tone: "#d7ff3a", none: "No hattrick yet. Three goals, one match." },
  maestro: { title: "Maestro", label: "Maestro", icon: "maestro", tone: "#7ee0c3", none: "No Maestro yet. Three assists, one match." },
  gotw: { title: "Goal of the Week", label: "Goal OTW", icon: "ball", tone: "#d7ff3a", none: "No Goal of the Week yet." },
  aotw: { title: "Assist of the Week", label: "Assist OTW", icon: "pass", tone: "#8ab4ff", none: "No Assist of the Week yet." },
  milestone: { title: "Career milestone", label: "Milestones", icon: "medal", tone: "#d9d8e6", none: "First milestone comes at 10 goals, assists or matches." },
  weak: { title: "Player of the Weak", label: "Player of the Weak", icon: "sad", tone: "#ff453a", none: "Clean. Keep it that way." },
  nyunda: { title: "Nyunda of the Week", label: "Nyunda", icon: "banana", tone: "#ffb02e", none: "Never slipped on camera." },
};

const SHAME: SlotKind[] = ["weak", "nyunda"];
export const isShame = (k: SlotKind) => SHAME.includes(k);
export const prizes = (slots: CabinetSlot[]) => slots.reduce((n, s) => n + (isShame(s.kind) ? 0 : s.items.length), 0);
/** Dust and cobwebs: nobody ever won anything here but Weak and Nyunda. Milestones come by themselves, so they don't clean it up. */
export const abandoned = (slots: CabinetSlot[]) => slots.every((s) => isShame(s.kind) || s.kind === "milestone" || !s.items.length);

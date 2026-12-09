import { createContext, type ReactNode, useContext, useEffect, useReducer } from "react";

// The working state of an action that waits on the server (DESIGN.md, section
// 10): from the moment it starts, a press or the browser handing over a
// passkey, until the next page shows. `on` names the button that carries the
// words: a form's action, or "main", the step's main button, when the browser
// started it (passkey autofill).
export type Working = { label: string; on: string } | null;

export type WorkingEvent = { type: "started"; label: string; on: string } | { type: "restored" };

// The first action holds until the page changes, a failure included, which
// always goes to a page that shows it: nothing else on the step can be
// pressed meanwhile. A page the browser's back button brings back from its
// back/forward cache is made ready again, so nobody is left waiting.
export function working(state: Working, event: WorkingEvent): Working {
  if (event.type === "started") return state ?? { label: event.label, on: event.on };
  return null;
}

type WorkingValue = { working: Working; dispatch: (event: WorkingEvent) => void };

export const WorkingContext = createContext<WorkingValue>({
  working: null,
  dispatch: () => {},
});

export const useWorking = () => useContext(WorkingContext);

// Around a page whose actions wait on the server: the sign-in, a recipe and
// its form. A page the back/forward cache restores comes back
// as it was left, mid-action: `pageshow` with `persisted` resets it.
export function WorkingProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(working, null);
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) dispatch({ type: "restored" });
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  return (
    <WorkingContext.Provider value={{ working: state, dispatch }}>
      {children}
    </WorkingContext.Provider>
  );
}

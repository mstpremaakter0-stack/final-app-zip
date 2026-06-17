import { useEffect } from "react";

/**
 * Prevents the user from navigating back to the Flavor marketing/dashboard pages.
 * When a user lands on a page using this hook, pressing the browser back button
 * will keep them on the current page instead of escaping to the previous origin entry.
 */
export function useTrapBack() {
  useEffect(() => {
    // Push a sentinel state so the first "back" press lands here instead of leaving.
    window.history.pushState({ __trap: true }, "", window.location.href);

    const onPop = () => {
      // Re-push so back keeps looping on this page.
      window.history.pushState({ __trap: true }, "", window.location.href);
    };

    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}

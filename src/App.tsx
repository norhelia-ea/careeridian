import { MatchModal, Scheduler } from "./components/Modals";
import { BottomNav, NAV, PresenterDock, TopNav, defaultPage } from "./components/Shell";
import Chats from "./pages/Chats";
import Discover from "./pages/Discover";
import Evaluation from "./pages/Evaluation";
import Landing from "./pages/Landing";
import Matches from "./pages/Matches";
import Onboarding from "./pages/Onboarding";
import { Availability, Requests } from "./pages/ProPages";
import { Profile, Saved } from "./pages/Profile";
import { useStore } from "./state/store";

export default function App() {
  const { state, page } = useStore();
  if (!state.started) return <Landing />;
  if (!state.onboarded) return <Onboarding />;
  const valid = page === "evaluation" || NAV[state.role].some((n) => n.key === page);
  const cur = valid ? page : defaultPage(state.role);
  const view = {
    discover: <Discover />, matches: <Matches />, chats: <Chats />, saved: <Saved />, profile: <Profile />,
    requests: <Requests />, availability: <Availability />, evaluation: <Evaluation />,
  }[cur];
  return (
    <div className="min-h-screen bg-canvas">
      <TopNav page={cur} />
      <main className="mx-auto max-w-6xl px-5 pb-32 pt-6 lg:px-8 lg:pb-24">{view}</main>
      <BottomNav page={cur} />
      <PresenterDock />
      <MatchModal />
      <Scheduler />
    </div>
  );
}

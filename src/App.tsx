import { MatchModal, Scheduler } from "./components/Modals";
import { tx } from "./lib/i18n";
import { BottomNav, NAV, PresenterDock, Toast, TopNav, defaultPage } from "./components/Shell";
import Chats from "./pages/Chats";
import Discover from "./pages/Discover";
import Evaluation from "./pages/Evaluation";
import Landing from "./pages/Landing";
import Matches from "./pages/Matches";
import Onboard from "./pages/Onboard";
import { Availability, Requests } from "./pages/ProPages";
import { Profile, Saved } from "./pages/Profile";
import { IdentityPicker, SignIn } from "./pages/Register";
import { useStore } from "./state/store";

function ApiDown({ message }: { message: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-6">
      <div className="card max-w-lg space-y-3" role="alert">
        <h1 className="text-2xl font-extrabold">{tx("Can’t reach the Careeridian API")}</h1>
        <p className="text-sm text-muted">{message}</p>
        <p className="text-sm">{tx("In a second terminal, from the project folder, run")} <code className="rounded bg-cloud px-1.5 py-0.5">{tx("npm run api")}</code> {tx("(it listens on port 8765), then reload this page.")}</p>
        <button className="btn-primary" onClick={() => location.reload()}>{tx("Reload")}</button>
      </div>
    </main>
  );
}

export default function App() {
  const { state, me, loading, fatal, page } = useStore();
  if (fatal) return <><ApiDown message={fatal} /></>;
  if (loading) return <main className="grid min-h-screen place-items-center bg-canvas"><p className="text-muted" role="status">{tx("Loading…")}</p></main>;
  if (!state || !me) {
    if (page === "register" || page === "register/student" || page === "register/professional")
      return <><Toast /><Onboard presetRole={page === "register/student" ? "student" : page === "register/professional" ? "professional" : undefined} /></>;
    if (page === "signin") return <SignIn />;
    if (page === "identities") return <IdentityPicker />;
    return <Landing />;
  }
  const valid = page === "evaluation" || NAV[state.role].some((n) => n.key === page);
  const cur = valid ? page : defaultPage(state.role);
  const view = {
    discover: <Discover />, matches: <Matches />, chats: <Chats />, saved: <Saved />, profile: <Profile />,
    requests: <Requests />, availability: <Availability />, evaluation: <Evaluation />,
  }[cur];
  return (
    <div className="min-h-screen bg-canvas">
      <TopNav page={cur} />
      <main className="mx-auto max-w-[1400px] px-5 pb-32 pt-6 lg:px-10 lg:pb-24" key={`${me.id}:${cur}`}>{view}</main>
      <BottomNav page={cur} />
      <PresenterDock />
      <MatchModal />
      <Scheduler />
      <Toast />
    </div>
  );
}

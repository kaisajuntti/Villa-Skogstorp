import { useEffect, useState } from "react";
import { useRooms } from "./state.js";
import { isUnlocked, canEdit, currentUser } from "./config.js";
import { logout, isRecoveryLink } from "./auth.js";
import { syncPull } from "./storage.js";
import { AskHost } from "./ask.jsx";
import Overview from "./pages/Overview.jsx";
import Project from "./pages/Project.jsx";
import Budget from "./pages/Budget.jsx";
import Zone from "./pages/Zone.jsx";
import Room from "./pages/Room.jsx";
import Login from "./pages/Login.jsx";
import Floors from "./pages/Floors.jsx";
import Expenses from "./pages/Expenses.jsx";
import Stairs from "./pages/Stairs.jsx";
import Drawings from "./pages/Drawings.jsx";
import Site from "./pages/Site.jsx";
import Inventory from "./pages/Inventory.jsx";
import { ChangePassword, RecoverPassword } from "./pages/Account.jsx";

// Tiny hash router: #/ · #/vaning/<kallare|plan1|plan2> · #/projekt · #/budget[/etapp2] · #/utgifter · #/konto · #/omrade/<id> · #/rum/<id>
function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [seg, id] = h.split("/");
  if (seg === "projekt") return { page: "projekt" };
  if (seg === "utgifter") return { page: "utgifter" };
  if (seg === "trappor") return { page: "trappor" };
  if (seg === "byggunderlag") return { page: "byggunderlag" };
  if (seg === "tomt") return { page: "tomt" };
  if (seg === "inventarier") return { page: "inventarier" };
  if (seg === "konto") return { page: "konto" };
  if (seg === "budget") return { page: "budget", id: id === "etapp2" ? "budget2" : "budget" };
  if (seg === "vaning") return { page: "vaning", id: id || "plan1" };
  if (seg === "omrade" && id) return { page: "omrade", id };
  if (seg === "rum" && id) return { page: "rum", id };
  return { page: "hem" };
}

export default function App() {
  const [unlocked, setUnlockedState] = useState(isUnlocked());
  useEffect(() => {
    const onCfg = () => setUnlockedState(isUnlocked());
    window.addEventListener("vs-config", onCfg);
    return () => window.removeEventListener("vs-config", onCfg);
  }, []);
  const [recovery, setRecovery] = useState(isRecoveryLink());
  if (recovery) return <RecoverPassword onDone={() => { setRecovery(false); setUnlockedState(isUnlocked()); }} />;
  if (!unlocked) return <Login onLoggedIn={() => setUnlockedState(true)} />;
  return <AppInner />;
}

function AppInner() {
  const [route, setRoute] = useState(parseHash());
  const roomsApi = useRooms();

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (route.page !== "rum") window.scrollTo(0, 0);
  }, [route]);

  // Pull on load and whenever the app regains focus.
  useEffect(() => {
    const pull = () => { if (document.visibilityState === "visible") syncPull(); };
    pull();
    document.addEventListener("visibilitychange", pull);
    window.addEventListener("focus", pull);
    return () => {
      document.removeEventListener("visibilitychange", pull);
      window.removeEventListener("focus", pull);
    };
  }, []);

  const isRoom = route.page === "rum" || route.page === "tomt";

  return (
    <div className="app">
      <nav className="nav">
        <a className="brand" href="#/">VILLA SKOGSTORP</a>
        <a className={"navlink" + (route.page === "hem" ? " active" : "")} href="#/">Översikt</a>
        <a className={"navlink" + (route.page === "vaning" ? " active" : "")} href="#/vaning/plan1">Våningar</a>
        <a className={"navlink" + (route.page === "inventarier" ? " active" : "")} href="#/inventarier">Inventarier</a>
        <a className={"navlink" + (route.page === "projekt" ? " active" : "")} href="#/projekt">Projekt</a>
        <a className={"navlink" + (route.page === "budget" ? " active" : "")} href="#/budget">Budget</a>
        <a className={"navlink" + (route.page === "utgifter" ? " active" : "")} href="#/utgifter">Utgifter</a>
        <a className={"navlink" + (route.page === "byggunderlag" ? " active" : "")} href="#/byggunderlag">Byggunderlag</a>
        <a className={"navlink" + (route.page === "tomt" ? " active" : "")} href="#/tomt">Tomt</a>
        <a className={"navlink" + (route.page === "trappor" ? " active" : "")} href="#/trappor">Trappor</a>
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          {!canEdit() && <span className="zonechip" title="Ditt konto har bara läsbehörighet">Skrivskyddad</span>}
          <a className={"navlink" + (route.page === "konto" ? " active" : "")} href="#/konto" title="Byt lösenord">Konto</a>
          <button className="navlink" style={{ background: "none", border: "none", cursor: "pointer" }}
            title={"Inloggad som " + (currentUser()?.email || "")}
            onClick={() => { if (confirm("Logga ut " + (currentUser()?.email || "") + " på den här enheten?")) logout(); }}>Logga ut</button>
        </span>
      </nav>
      <AskHost />
      <div className={"main" + (isRoom ? " noscroll" : "")}>
        {route.page === "hem" && <Overview rooms={roomsApi.rooms} />}
        {route.page === "vaning" && <Floors floorId={route.id} rooms={roomsApi.rooms} />}
        {route.page === "projekt" && <Project />}
        {route.page === "inventarier" && <Inventory />}
        {route.page === "budget" && <Budget key={route.id} id={route.id} />}
        {route.page === "utgifter" && <Expenses />}
        {route.page === "trappor" && <Stairs />}
        {route.page === "tomt" && <Site />}
        {route.page === "byggunderlag" && <Drawings />}
        {route.page === "konto" && <ChangePassword />}
        {route.page === "omrade" && <Zone zoneId={route.id} roomsApi={roomsApi} />}
        {route.page === "rum" && <Room roomId={route.id} roomsApi={roomsApi} />}
      </div>
    </div>
  );
}

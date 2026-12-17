"use client";

import { FormEvent, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser } from "../lib/supabase";

type Exchange = { id: string; title: string; code: string; status: string };
type Participant = { id: string; display_name: string; user_id: string };
const OWNER_UID = "6ae864f8-9304-49ad-baf8-1fd978f227dc";

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [activeExchange, setActiveExchange] = useState<Exchange | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [myParticipantId, setMyParticipantId] = useState("");
const [giftIdeas, setGiftIdeas] = useState("");
const [candyIdeas, setCandyIdeas] = useState("");
const [snackIdeas, setSnackIdeas] = useState("");
const [bonusItem, setBonusItem] = useState("");
const [myRecipient, setMyRecipient] = useState("");
  

  const supabase = supabaseBrowser();
  const isOwner = user?.id === OWNER_UID;

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data }) => { if (alive) setUser(data.user); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (user) loadExchanges();
    else { setExchanges([]); setActiveExchange(null); setParticipants([]); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function loadExchanges() {
    const { data, error } = await supabase
      .from("exchanges")
      .select("id,title,code,status")
      .order("created_at", { ascending: false });
    if (error) { setMessage(error.message); return; }
    setExchanges((data ?? []) as Exchange[]);
  }

  async function loadParticipants(exchange: Exchange) {
    setActiveExchange(exchange);
    const { data, error } = await supabase
      .from("participants")
      .select("id,display_name,user_id")
      .eq("exchange_id", exchange.id)
      .order("joined_at", { ascending: true });
    if (error) { setMessage(error.message); return; }
    setParticipants((data ?? []) as Participant[]);
    setMyRecipient("");
    await loadMyWishlist(exchange);
    if (exchange.status === "drawn") await loadMyRecipient(exchange.id);
  }
  async function saveWishlist(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!myParticipantId) {
    setMessage("Please open an exchange you have joined first.");
    return;
  }

  const gifts = giftIdeas.split("\n").map(x => x.trim()).filter(Boolean);
  const candy = candyIdeas.split("\n").map(x => x.trim()).filter(Boolean);
  const snacks = snackIdeas.split("\n").map(x => x.trim()).filter(Boolean);

  if (gifts.length !== 5 || candy.length !== 5 || snacks.length !== 3 || !bonusItem.trim()) {
    setMessage("Please enter 5 gift ideas, 5 candy ideas, 3 snack ideas, and a bonus item.");
    return;
  }

  setBusy(true);
  setMessage("");

  const wishlist = {
    participant_id: myParticipantId,
    gift_ideas: gifts,
    candy_ideas: candy,
    snack_ideas: snacks,
    bonus_item: bonusItem.trim(),
  };

  const { data: existing, error: findError } = await supabase
    .from("wishlists")
    .select("participant_id")
    .eq("participant_id", myParticipantId)
    .maybeSingle();

  if (findError) {
    setBusy(false);
    setMessage(findError.message);
    return;
  }

  const result = existing
    ? await supabase.from("wishlists").update(wishlist).eq("participant_id", myParticipantId)
    : await supabase.from("wishlists").insert(wishlist);

  setBusy(false);
  setMessage(result.error ? result.error.message : "Your wishlist has been saved!");
}
async function loadMyWishlist(exchange: Exchange) {
  if (!user) return;

  const { data: participant, error: participantError } = await supabase
    .from("participants")
    .select("id")
    .eq("exchange_id", exchange.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (participantError) {
    setMessage(participantError.message);
    return;
  }

  if (!participant) {
    setMyParticipantId("");
    return;
  }

  setMyParticipantId(participant.id);

  const { data, error } = await supabase
    .from("wishlists")
    .select("gift_ideas,candy_ideas,snack_ideas,bonus_item")
    .eq("participant_id", participant.id)
    .maybeSingle();

  if (error) {
    setMessage(error.message);
    return;
  }

  setGiftIdeas(Array.isArray(data?.gift_ideas) ? data.gift_ideas.join("\n") : "");
  setCandyIdeas(Array.isArray(data?.candy_ideas) ? data.candy_ideas.join("\n") : "");
  setSnackIdeas(Array.isArray(data?.snack_ideas) ? data.snack_ideas.join("\n") : "");
  setBonusItem(data?.bonus_item ?? "");
}
  async function signIn(event: FormEvent<HTMLFormElement>) {
    
    event.preventDefault(); setBusy(true); setMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(), options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    setMessage(error ? error.message : "Check your email for your secure sign-in link.");
  }

  async function createExchange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("create_exchange", { p_title: title });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const created = data?.[0];
    if (!created) { setMessage("The exchange was created, but its details could not be loaded. Refresh and check My exchanges."); return; }
    setTitle(""); setMessage(`Your exchange is ready! Share this join code: ${created.join_code}`);
    await loadExchanges();
  }

  async function joinExchange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("join_exchange", {
      p_code: joinCode.trim(), p_display_name: displayName.trim(),
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const joined = data?.[0];
    setMessage(joined ? `You're in ${joined.exchange_title}!` : "You joined the exchange.");
    setJoinCode(""); await loadExchanges();
  }

  async function copyExchangeCode() {
    if (!activeExchange) return;
    try {
      await navigator.clipboard.writeText(activeExchange.code);
      setMessage("Join code copied!");
    } catch {
      setMessage("Your join code is: " + activeExchange.code);
    }
  }

  async function closeRegistration() {
    if (!activeExchange) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("close_exchange_registration", {
      p_exchange_id: activeExchange.id,
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setMessage("Registration is closed. You can now run the Secret Giver draw.");
    const updated = { ...activeExchange, status: "closed" };
    setActiveExchange(updated);
    await loadExchanges();
  }

  async function runSecretDraw() {
    if (!activeExchange) return;
    const confirmed = window.confirm("Ready to make the Secret Giver assignments? This can only be done once.");
    if (!confirmed) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("run_secret_draw", {
      p_exchange_id: activeExchange.id,
    });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const updated = { ...activeExchange, status: "drawn" };
    setActiveExchange(updated);
    await loadExchanges();
    await loadMyRecipient(activeExchange.id);
    setMessage("The Secret Giver draw is complete! Each participant can now see only their own recipient.");
  }

  async function loadMyRecipient(exchangeId: string) {
    const { data, error } = await supabase.rpc("get_my_secret_recipient", {
      p_exchange_id: exchangeId,
    });
    if (error) { setMessage(error.message); return; }
    setMyRecipient(data?.[0]?.recipient_name ?? "");
  }

  async function signOut() { await supabase.auth.signOut(); setMessage("You have signed out."); }

  return <main>
    <nav><span className="moonmark">☾</span> THE SECRET CRESCENT <small>EID BASKET EXCHANGE</small></nav>
    <section className="hero"><div className="kicker">A LITTLE EID MAGIC</div><h1>Give a little.<br/><i>Make it memorable.</i></h1><p>A secret Eid basket exchange for your favourite people. Join your friends, share your wishlist, vote on the details, and let the surprise begin.</p><a className="button" href="#join">{user ? "Go to your exchange space ↗" : "Join an exchange ↗"}</a><span className="crescent">☾</span><span className="star">✦</span></section>
    <section className="how"><div className="kicker">THE GOOD PART</div><h2>Three little steps</h2><div className="cards"><article><b>01</b><h3>Join your people</h3><p>Enter the private code for your friends' Eid exchange.</p></article><article><b>02</b><h3>Make your wishlist</h3><p>Add gift ideas, sweets and snacks for your secret giver.</p></article><article><b>03</b><h3>Wait for the surprise</h3><p>Your recipient is revealed privately when the draw is ready.</p></article></div></section>
    <section className="join" id="join">
      {!user ? <><div><div className="kicker">YOUR INVITATION STARTS HERE</div><h2>Ready to join?</h2><p>Sign in with your email first. Your exchange owner will share the join code with you.</p></div><form onSubmit={signIn}><label>Email address</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><button disabled={busy}>{busy ? "Sending..." : "Send me a sign-in link"}</button>{message && <p role="status">{message}</p>}</form></> : <>
        <div><div className="kicker">YOUR PRIVATE EXCHANGE SPACE</div><h2>Welcome in</h2><p>Signed in as {user.email}. Create an exchange for your group or join one with a code.</p><button type="button" className="secondary" onClick={signOut}>Sign out</button></div>
        <div className="workspace">
          {isOwner && <form onSubmit={createExchange}><h3>Create an exchange</h3><label>Exchange name</label><input required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Our Eid basket exchange"/><button disabled={busy}>Create exchange</button></form>}
          <form onSubmit={joinExchange}><h3>Join your friends</h3><label>Your display name</label><input required maxLength={40} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="How friends will see you"/><label>Join code</label><input required value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="8-character code"/><button disabled={busy}>Join exchange</button></form>
          {message && <p role="status" className="notice">{message}</p>}
        </div>
      </>}
    </section>
    {user && <section className="exchange-list"><div className="kicker">YOUR GROUPS</div><h2>My exchanges</h2>{exchanges.length === 0 ? <p>No exchanges yet. Create one or join with a code above.</p> : <div className="exchange-grid">{exchanges.map(exchange => <button className="exchange-card" key={exchange.id} onClick={() => loadParticipants(exchange)}><strong>{exchange.title}</strong><span>{exchange.status}</span></button>)}</div>}

{activeExchange && <>
  <div className="roster">
    <h3>{activeExchange.title}</h3>
    <p>Exchange status: {activeExchange.status}</p>
    <p><strong>Join code:</strong> {activeExchange.code}</p>
    <button type="button" onClick={copyExchangeCode}>Copy join code</button>
    {isOwner && activeExchange.status === "open" && (
      <button type="button" disabled={busy} onClick={closeRegistration}>Close registration</button>
    )}
    {isOwner && activeExchange.status === "closed" && (
      <button type="button" disabled={busy} onClick={runSecretDraw}>Run Secret Giver draw</button>
    )}
    {activeExchange.status === "drawn" && (
      <div className="secret-result">
        <h3>Your Secret Giver recipient</h3>
        {myRecipient ? <p>You are making a basket for <strong>{myRecipient}</strong>!</p> : <p>Your assignment could not be loaded. Try selecting this exchange again.</p>}
      </div>
    )}
    <p>Participant roster</p>
    {participants.length ? (
      <ul>
        {participants.map(person => (
          <li key={person.id}>
            {person.display_name}{person.user_id === user.id ? " (you)" : ""}
          </li>
        ))}
      </ul>
    ) : <p>No participants yet.</p>}
  </div>

  {myParticipantId && <form className="wishlist-form" onSubmit={saveWishlist}>
    <h3>My Eid wishlist</h3>
    <p>Write one idea per line.</p>

    <label>5 gift ideas</label>
    <textarea required rows={5} value={giftIdeas} onChange={e => setGiftIdeas(e.target.value)} placeholder={"Gift idea 1\nGift idea 2\nGift idea 3\nGift idea 4\nGift idea 5"} />

    <label>5 candy and chocolate ideas</label>
    <textarea required rows={5} value={candyIdeas} onChange={e => setCandyIdeas(e.target.value)} placeholder={"Candy idea 1\nCandy idea 2\nCandy idea 3\nCandy idea 4\nCandy idea 5"} />

    <label>3 snack ideas</label>
    <textarea required rows={3} value={snackIdeas} onChange={e => setSnackIdeas(e.target.value)} placeholder={"Snack idea 1\nSnack idea 2\nSnack idea 3"} />

    <label>Bonus item</label>
    <input required value={bonusItem} onChange={e => setBonusItem(e.target.value)} placeholder="Your bonus item" />

    <button disabled={busy}>{busy ? "Saving..." : "Save my wishlist"}</button>
  </form>}
</>}
    </section>}
    <footer>☾ THE SECRET CRESCENT <span>Made for a sweeter Eid · Keep the surprise secret</span></footer>
  </main>;
}

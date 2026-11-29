"use client";

import type { CatAvatar, LeagueId } from "@arandu/contracts";
import Image from "next/image";
import { useState, useTransition } from "react";
import { saveProfile } from "./actions";
import { BREEDS, CATS, NICKNAME } from "./cats";
import styles from "./voce.module.css";

/**
 * Who the person is in the league: their cat, nickname and league. Tapping the cat opens the editor under it, the 35
 * cats by breed and the nickname, saved together.
 */
export function ProfileEditor({
  cat,
  nickname,
  league,
}: {
  cat: CatAvatar | null;
  /** The name the league shows: the one chosen, or the API's "Leitor NNNN" before any. */
  nickname: string;
  league: { id: LeagueId; name: string };
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(cat ?? CATS[0]!);
  const [name, setName] = useState(nickname);
  const [refused, setRefused] = useState(false);
  const [saving, startSaving] = useTransition();
  const valid = NICKNAME.test(name.trim());
  const changed = picked !== cat || name.trim() !== nickname;

  const save = () =>
    startSaving(async () => {
      const result = await saveProfile(picked, name.trim() === nickname ? null : name);
      setRefused(result !== null);
      if (!result) setOpen(false);
    });

  return (
    <section className={styles.who}>
      <div className={styles.me}>
        <button
          type="button"
          className={styles.face}
          aria-expanded={open}
          aria-controls="voce-editor"
          aria-label="Trocar seu gato e seu nome"
          onClick={() => setOpen(!open)}
        >
          {(open || cat) && <Image src={`/img/npcs/${open ? picked : cat}.webp`} alt="" width={76} height={76} />}
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 20h4L19 9l-4-4L4 16z" />
          </svg>
        </button>
        <div>
          <h2>{nickname}</h2>
          {cat && <p>{BREEDS[cat]}</p>}
          <p className={styles.league}>
            <Image src={`/img/leagues/${league.id}.webp`} alt="" width={22} height={22} />
            Liga {league.name}
          </p>
        </div>
      </div>

      {open && (
        <div id="voce-editor" className={styles.editor}>
          <label data-bad={(name !== "" && !valid) || refused || undefined}>
            Seu nome na liga
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setRefused(false);
              }}
              maxLength={20}
              autoComplete="nickname"
            />
            <small>De 2 a 20 letras, números, espaço ou . _ -</small>
          </label>
          <p className={styles.cap} id="voce-cats">
            Escolha seu gato
          </p>
          <ul className={styles.cats} aria-labelledby="voce-cats">
            {CATS.map((c) => (
              <li key={c}>
                <button type="button" aria-pressed={c === picked} onClick={() => setPicked(c)}>
                  <Image src={`/img/npcs/${c}.webp`} alt="" width={72} height={72} />
                  {BREEDS[c]}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className={styles.save} disabled={!valid || !changed || saving} onClick={save}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>
      )}
    </section>
  );
}

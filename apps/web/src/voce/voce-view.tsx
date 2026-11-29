import { signOut } from "@/auth/actions";
import { MainButton } from "@/ui/main-button";
import styles from "./voce.module.css";

// Você, in its sheet over the bottom nav: built in a later step; for now only the way out of the account.
export function VoceView() {
  return (
    <div className={styles.voce}>
      <form action={signOut}>
        <MainButton type="submit">Sair da conta</MainButton>
      </form>
    </div>
  );
}

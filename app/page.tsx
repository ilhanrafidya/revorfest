import { Hero, Statement } from "@/components/hero";
import { Overview } from "@/components/overview";
import { KitShowcase } from "@/components/kit-showcase";
import { WrappedBanner } from "@/components/wrapped-banner";
import { VoteBanner } from "@/components/vote-banner";
import { currentPlayer } from "@/lib/session";

export default async function HomePage() {
  const me = await currentPlayer();
  const member = !!me;
  return (
    <>
      <Hero compact={member} />
      {!member && <Statement />}
      <div className="relative z-10 pb-14 md:pb-20">
        <VoteBanner />
        <WrappedBanner />
      </div>
      <Overview member={member} />
      <KitShowcase player={me ? { name: me.display_name, number: me.jersey_number } : null} />
    </>
  );
}

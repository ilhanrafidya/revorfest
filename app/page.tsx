import { Hero, Statement } from "@/components/hero";
import { Overview } from "@/components/overview";
import { KitShowcase } from "@/components/kit-showcase";
import { WrappedBanner } from "@/components/wrapped-banner";
import { VoteBanner } from "@/components/vote-banner";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Statement />
      <div className="relative z-10 pb-14 md:pb-20">
        <VoteBanner />
        <WrappedBanner />
      </div>
      <Overview />
      <KitShowcase />
    </>
  );
}

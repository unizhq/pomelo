import { Link } from "react-router-dom";
import { buttonVariants } from "../ui/button-variants";
import { Wrap } from "../layout/Wrap";
import { CampusCarousel } from "./CampusCarousel";

export function CampusLife() {
  return (
    <Wrap>
      <section
        className="mt-[72px] grid items-center gap-7 min-[821px]:mt-[112px] min-[821px]:grid-cols-[4fr_7fr] min-[821px]:gap-20"
        aria-labelledby="campus-life-heading"
      >
        <div>
          <h2 id="campus-life-heading" className="u-section text-head">
            Life on campus
          </h2>
          <p className="mt-2.5 mb-7 max-w-[320px] text-[17px] leading-[26px] text-text-2">
            Events, sport, cultural programmes and workshops at Ongole.
          </p>
          <Link to="/institute/campuslife" className={buttonVariants({ variant: "outline" })}>
            About campus life
          </Link>
        </div>
        <div className="aspect-[16/9] min-w-0">
          <CampusCarousel />
        </div>
      </section>
    </Wrap>
  );
}

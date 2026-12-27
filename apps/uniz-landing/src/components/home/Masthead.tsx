import { Link } from "react-router-dom";
import { buttonVariants } from "../ui/button-variants";
import { Wrap } from "../layout/Wrap";
import { EditableText } from "../preview/EditRegion";
import { useSiteContent } from "@/components/site-context";
import { PORTAL_URL } from "@/lib/portal";
import { cn } from "@/lib/utils";

export function Masthead() {
  const { hero } = useSiteContent();
  return (
    <section className="relative isolate overflow-hidden bg-navy-900 text-white">
      <img
        src="/media/campus-hero.webp"
        alt="The academic buildings and grounds of the Ongole campus"
        width={1920}
        height={1278}
        decoding="async"
        fetchPriority="high"
        className="h-[220px] w-full object-cover min-[821px]:absolute min-[821px]:inset-0 min-[821px]:-z-10 min-[821px]:h-full"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 hidden bg-gradient-to-r from-navy-950/95 via-navy-950/70 to-navy-950/10 min-[821px]:block"
      />
      <Wrap>
        <div className="py-10 min-[821px]:flex min-[821px]:min-h-[560px] min-[821px]:flex-col min-[821px]:justify-center min-[821px]:py-20">
          <EditableText
            region="hero-eyebrow"
            value={hero.eyebrow}
            as="p"
            className="text-[15px] leading-[22px] text-chrome-link"
          />
          <EditableText
            region="hero-title"
            value={hero.title}
            as="h1"
            className="u-display mt-[14px] mb-[18px] max-w-[760px] text-balance text-white min-[821px]:mt-4 min-[821px]:mb-6"
          />
          <EditableText
            region="hero-subtitle"
            value={hero.subtitle}
            as="p"
            className="u-lede mb-7 max-w-[500px] text-chrome-link min-[821px]:mb-10"
          />
          <div className="flex flex-col gap-3 min-[640px]:flex-row">
            <Link
              to="/admissions"
              className={cn(
                buttonVariants({ variant: "outline", size: "hero" }),
                "focus-chrome w-full border-white bg-white text-navy-900 hover:bg-navy-100 min-[640px]:w-auto",
              )}
            >
              Admissions
            </Link>
            <a
              href={PORTAL_URL}
              className={cn(
                buttonVariants({ variant: "outline", size: "hero" }),
                "focus-chrome w-full border-white text-white hover:bg-white/10 min-[640px]:w-auto",
              )}
            >
              Student portal
            </a>
          </div>
        </div>
      </Wrap>
    </section>
  );
}

import { usePageTitle } from "../lib/usePageTitle";
import { AnnouncementTicker } from "../components/home/AnnouncementTicker";
import { HomeBanners } from "../components/home/HomeBanners";
import { HomeUpdates } from "../components/home/HomeUpdates";
import { Masthead } from "../components/home/Masthead";
import { HomeNotices } from "../components/home/HomeNotices";
import { ServiceIndex } from "../components/home/ServiceIndex";
import { CampusLife } from "../components/home/CampusLife";
import { Leadership } from "../components/home/Leadership";

export function HomePage() {
  usePageTitle("RGUKT Ongole");

  return (
    <>
      <Masthead />
      <AnnouncementTicker />
      <HomeBanners />
      <HomeUpdates />
      <div className="mt-12 min-[821px]:mt-20">
        <ServiceIndex />
      </div>
      <HomeNotices />
      <CampusLife />
      <Leadership />
    </>
  );
}

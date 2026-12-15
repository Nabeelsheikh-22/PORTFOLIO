import { content } from "@/content";
import PrivacyPolicy from "@/components/PrivacyPolicy";

export default function Footer() {
  return (
    <footer className="site-footer label">
      <PrivacyPolicy />
      <p>
        &copy; {new Date().getFullYear()} {content.name}. All rights reserved
      </p>
    </footer>
  );
}

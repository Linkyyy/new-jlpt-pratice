"use client";

import { Icon } from "./icons";
import PracticeHub from "./practice-hub";
import StudyArt from "./study-art";

export default function Page() {
  return <PracticeHub StudyArt={StudyArt} ToolIcon={Icon} />;
}

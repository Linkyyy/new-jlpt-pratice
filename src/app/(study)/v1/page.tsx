"use client";

import PracticeHub from "../practice-hub";
import { StudyArt, ToolIcon } from "./illustrations";
import "./v1.css";

export default function Page() {
  return <PracticeHub StudyArt={StudyArt} ToolIcon={ToolIcon} />;
}

import type { ReactNode } from "react";
import { BarChart3, Briefcase, Compass, Cpu, Globe, GraduationCap, Handshake, Landmark, Layers, Lightbulb, Megaphone, MessagesSquare, PieChart, Route, Users } from "lucide-react";

export const GOAL_META: Record<string, { icon: ReactNode; sub: string }> = {
  "Explore career paths": { icon: <Compass size={20} />, sub: "Discover what’s possible." },
  "Understand the U.S. job market": { icon: <Briefcase size={20} />, sub: "Learn how things work here." },
  "Learn about an industry": { icon: <Lightbulb size={20} />, sub: "Get an insider’s perspective." },
  "Improve professional communication": { icon: <MessagesSquare size={20} />, sub: "Feel more confident." },
  "Build meaningful connections": { icon: <Users size={20} />, sub: "Grow your professional circle." },
  "Explore career transitions": { icon: <Route size={20} />, sub: "Find your next direction." },
};
export const FIELD_ICON: Record<string, ReactNode> = {
  "Data Analytics": <BarChart3 size={18} />, "Business Intelligence": <PieChart size={18} />, Finance: <Landmark size={18} />, Technology: <Cpu size={18} />,
  Marketing: <Megaphone size={18} />, Consulting: <Handshake size={18} />, "Product Management": <Layers size={18} />, "Other industries": <Globe size={18} />,
  Healthcare: <Lightbulb size={18} />, Education: <GraduationCap size={18} />,
};


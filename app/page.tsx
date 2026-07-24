import type { Metadata } from "next";
import Game from "./game";

export const metadata: Metadata = {
  title: "Kill the Camera",
  description: "Survive the show. Break the System.",
};

export default function Home() {
  return <Game />;
}

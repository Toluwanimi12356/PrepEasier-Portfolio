import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./context/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#111827",
        mist: "#F5F7FB",
        vault: "#0A5B6F",
        vaultLight: "#CFE8EE",
        highlight: "#F5B700",
      },
    },
  },
  plugins: [],
};

export default config;

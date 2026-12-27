import { allMarkets, now } from "./fixtures.mjs";
Date.now = () => now;
allMarkets();

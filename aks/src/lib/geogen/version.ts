import { product } from "../akg/product.ts";

export const GEOGEN_VERSION = product.version;
export const GEOGEN_VERSION_LABEL = `v${GEOGEN_VERSION}`;
export const GEOGEN_SHORT_VERSION = GEOGEN_VERSION_LABEL.split(".").slice(0, 2).join(".");
export const GEOGEN_CONTRACT_VERSION = "0.1.0";
export const GEOGEN_BRAND_BLUE = "#9E3B3E";
export const AKS_BRAND_RED = "#9E3B3E";
export const AKS_BRAND_RED_DARK = "#E5B2B3";
export const GEOGEN_REPO_URL = product.repositoryUrl;
export const GEOGEN_PORTFOLIO_URL = "https://www.fernandobragaportfolio.com.br/";

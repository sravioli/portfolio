export const HOST = "github.com";
export const OWNER = "sravioli";
export const BRANCH = "main";
export const REPOSITORIES_API_URL = `https://api.github.com/users/${OWNER}/repos?per_page=100`;

export const repositoryUrl = (repository: string, owner = OWNER): string =>
  `https://${HOST}/${owner}/${repository}`;

export const rawFileUrl = (repository: string, path: string, owner = OWNER): string =>
  `https://raw.githubusercontent.com/${owner}/${repository}/${BRANCH}/${path}`;

export const fileUrl = (repository: string, path: string, owner = OWNER): string =>
  `${repositoryUrl(repository, owner)}/blob/${BRANCH}/${path}`;

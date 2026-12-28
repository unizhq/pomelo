import { BASE_URL } from "./endpoints";

const root = `${BASE_URL}/academics/branch-submissions`;
const semester = (id: string) => `${root}/${encodeURIComponent(id)}`;
/** AI/ML has no slash in the path: the server keys it as AIML. */
const branchPath = (id: string, branch: string) => `${semester(id)}/${encodeURIComponent(branch)}`;

export const BRANCH_SUBMISSIONS = root;
export const BRANCH_SUBMISSION = branchPath;
export const BRANCH_TEMPLATE = (id: string, branch: string) => `${branchPath(id, branch)}/template`;
export const BRANCH_UPLOAD = (id: string, branch: string) => `${branchPath(id, branch)}/upload`;
export const BRANCH_SUBMIT = (id: string, branch: string) => `${branchPath(id, branch)}/submit`;
export const BRANCH_SEND_BACK = (id: string, branch: string) => `${branchPath(id, branch)}/send-back`;
export const BRANCH_FORWARD = (id: string) => `${semester(id)}/forward`;
export const BRANCH_PUBLISH = (id: string) => `${semester(id)}/publish`;

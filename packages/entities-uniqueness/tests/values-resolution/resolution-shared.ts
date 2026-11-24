// Two imported constants: the SAME object referenced from different modules
// resolves to one value tree (a legitimate duplicate); DIFFERENT constants hold
// different values (two configs, not a copy).
export const SHARED_SETTINGS = {
	region: "eu-west-1",
	retries: 3,
	timeoutMs: 5000,
};

export const OTHER_SETTINGS = {
	region: "us-east-1",
	retries: 7,
	timeoutMs: 9000,
};

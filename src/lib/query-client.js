import { QueryClient } from '@tanstack/react-query';


export const queryClientInstance = new QueryClient({
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			retry: 1,
			staleTime: 60 * 1000,      // 1 min default — prevents redundant refetches on navigation
			gcTime: 10 * 60 * 1000,   // keep cache 10 min after last use
		},
	},
});
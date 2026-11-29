import { useSession } from "@ra/auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/** Pseudo du compte Ra Pilot (le même dans toutes les apps). */
export function useDisplayName() {
  const userId = useSession().session?.user.id ?? null;
  return useQuery({
    queryKey: ["profile", userId, "display-name"],
    enabled: userId !== null,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", userId as string)
        .maybeSingle();
      if (error) throw error;
      return (data?.display_name as string | null | undefined) ?? "";
    },
  });
}

export function useSetDisplayName() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.rpc("set_display_name", { p_name: name });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["profile"] }),
  });
}

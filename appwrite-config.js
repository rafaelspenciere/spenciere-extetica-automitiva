// Configuração pública do Appwrite. Não coloque chaves de API neste arquivo.
export const appwriteConfig = {
  endpoint: "https://nyc.cloud.appwrite.io/v1",
  projectId: "6b1e0138000b9ce113fd",
  databaseId: "spenciere_main",
  tables: {
    customers: "customer_profiles",
    staff: "staff_profiles",
    vehicles: "vehicles",
    orders: "service_orders",
    history: "service_history",
    queue: "queue_settings",
    messages: "customer_messages"
  },
  storage: { vehiclePhotos: "vehicle_photos" },
  staffTeamId: "spenciere_staff",
  functionId: "spenciere_api"
};

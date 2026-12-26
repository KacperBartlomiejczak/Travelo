
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "count": number,"day": string,"kind": string,"user_id": string
                  }
                  Insert: {
                    "count": number,"day": string,"kind"?: string,"user_id": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expenses": {
                  Row: {
                    "amount_minor": number,"category": string,"created_at": string,"currency": string,"deleted_at": string | null,"id": string,"member_id": string | null,"name": string,"spent_on": string,"trip_id": string,"updated_at": string
                  }
                  Insert: {
                    "amount_minor": number,"category": string,"created_at": string,"currency": string,"deleted_at"?: string | null,"id": string,"member_id"?: string | null,"name": string,"spent_on": string,"trip_id": string,"updated_at": string
                  }
                  Update: {
                    "amount_minor"?: number,"category"?: string,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"member_id"?: string | null,"name"?: string,"spent_on"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_member_fkey"
      columns: ["trip_id","member_id"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","id"]
    },{
      foreignKeyName: "expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"flight_segments": {
                  Row: {
                    "arrive_at": string,"arrive_tz": string,"depart_at": string,"depart_tz": string,"direction": string,"flight_number": string | null,"from_iata": string,"id": string,"position": number,"to_iata": string,"trip_id": string
                  }
                  Insert: {
                    "arrive_at": string,"arrive_tz": string,"depart_at": string,"depart_tz": string,"direction": string,"flight_number"?: string | null,"from_iata": string,"id": string,"position": number,"to_iata": string,"trip_id": string
                  }
                  Update: {
                    "arrive_at"?: string,"arrive_tz"?: string,"depart_at"?: string,"depart_tz"?: string,"direction"?: string,"flight_number"?: string | null,"from_iata"?: string,"id"?: string,"position"?: number,"to_iata"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "flight_segments_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_change_requests": {
                  Row: {
                    "created_at": string,"id": string,"reason": string | null,"replaced_place_ids": NonNullable<Json>,"replacement": NonNullable<Json>,"requested_by": string,"status": string,"target": NonNullable<Json>,"trip_id": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"reason"?: string | null,"replaced_place_ids"?: NonNullable<Json>,"replacement"?: NonNullable<Json>,"requested_by": string,"status": string,"target": NonNullable<Json>,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"reason"?: string | null,"replaced_place_ids"?: NonNullable<Json>,"replacement"?: NonNullable<Json>,"requested_by"?: string,"status"?: string,"target"?: NonNullable<Json>,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_change_requests_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_id": string | null,"created_at": string,"friend_code": string,"id": string,"interests": (string)[],"updated_at": string,"username": string
                  }
                  Insert: {
                    "avatar_id"?: string | null,"created_at"?: string,"friend_code"?: string,"id": string,"interests": (string)[],"updated_at"?: string,"username": string
                  }
                  Update: {
                    "avatar_id"?: string | null,"created_at"?: string,"friend_code"?: string,"id"?: string,"interests"?: (string)[],"updated_at"?: string,"username"?: string
                  }
                  Relationships: [
                    
                  ]
                },"trip_members": {
                  Row: {
                    "budget_level": string | null,"daily_budget_minor": number,"dietary_notes": string | null,"display_name": string,"id": string,"interests": (string)[],"pace": string | null,"role": string,"trip_id": string,"user_id": string | null
                  }
                  Insert: {
                    "budget_level"?: string | null,"daily_budget_minor": number,"dietary_notes"?: string | null,"display_name": string,"id": string,"interests"?: (string)[],"pace"?: string | null,"role": string,"trip_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "budget_level"?: string | null,"daily_budget_minor"?: number,"dietary_notes"?: string | null,"display_name"?: string,"id"?: string,"interests"?: (string)[],"pace"?: string | null,"role"?: string,"trip_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_members_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_photos": {
                  Row: {
                    "created_at": string,"id": string,"taken_at": string | null,"trip_id": string
                  }
                  Insert: {
                    "created_at": string,"id": string,"taken_at"?: string | null,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"taken_at"?: string | null,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_photos_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_plan_drafts": {
                  Row: {
                    "created_at": string,"date": string,"from_slot": string,"id": string,"items": NonNullable<Json>,"trip_id": string,"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"date": string,"from_slot": string,"id"?: string,"items": NonNullable<Json>,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"from_slot"?: string,"id"?: string,"items"?: NonNullable<Json>,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_plan_drafts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_plans": {
                  Row: {
                    "created_at": string,"days": NonNullable<Json>,"model": string,"settings": Json | null,"trip_id": string
                  }
                  Insert: {
                    "created_at"?: string,"days": NonNullable<Json>,"model": string,"settings"?: Json | null,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"days"?: NonNullable<Json>,"model"?: string,"settings"?: Json | null,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_plans_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: true
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_unlocks": {
                  Row: {
                    "created_at": string,"is_sandbox": boolean,"transaction_id": string,"trip_id": string | null,"user_id": string
                  }
                  Insert: {
                    "created_at"?: string,"is_sandbox": boolean,"transaction_id": string,"trip_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"is_sandbox"?: boolean,"transaction_id"?: string,"trip_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_unlocks_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: true
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "base_currency": string,"budget_updated_at": string,"cover_image_uri": string,"created_at": string,"daily_budget_minor": number,"destination": string,"end_date": string,"id": string,"name": string,"owner_id": string,"start_date": string
                  }
                  Insert: {
                    "base_currency": string,"budget_updated_at": string,"cover_image_uri"?: string,"created_at"?: string,"daily_budget_minor": number,"destination": string,"end_date": string,"id": string,"name": string,"owner_id"?: string,"start_date": string
                  }
                  Update: {
                    "base_currency"?: string,"budget_updated_at"?: string,"cover_image_uri"?: string,"created_at"?: string,"daily_budget_minor"?: number,"destination"?: string,"end_date"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"start_date"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_place_proposal":
{ Args: { "p_limit": number,"p_request_id": string,"p_settled": (string)[],"p_trip_id": string }; Returns: string
                           },
"accept_plan_change":
{ Args: { "p_days": Json,"p_expected_version": string,"p_next_created_at": string,"p_request_id": string,"p_trip_id": string }; Returns: string
                           },
"add_place_proposal":
{ Args: { "p_id": string,"p_limit": number,"p_place_id": string,"p_settled": (string)[],"p_trip_id": string,"p_user_id": string }; Returns: string
                           },
"add_trip_member":
{ Args: { "member": Json }; Returns: undefined
                           },
"consume_ai_quota":
{ Args: { "p_limit": number,"p_user_id": string }; Returns: number
                           } |
{ Args: { "p_kind": string,"p_limit": number,"p_user_id": string }; Returns: number
                           },
"create_trip":
{ Args: { "members": Json,"segments": Json,"trip": Json }; Returns: undefined
                           },
"find_profile_by_friend_code":
{ Args: { "code": string }; Returns: {
              "interests": (string)[],"username": string
            }[]
                           },
"refund_ai_quota":
{ Args: { "p_kind": string,"p_user_id": string }; Returns: undefined
                           },
"remove_trip_member":
{ Args: { "member_id": string,"trip_id": string }; Returns: undefined
                           },
"set_trip_budget":
{ Args: { "members": Json,"organizer_daily_minor": number,"trip_id": string,"updated_at": string }; Returns: undefined
                           },
"trip_organizer_username":
{ Args: { "trip_id": string }; Returns: string
                           },
"upsert_expense":
{ Args: { "expense": Json }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const

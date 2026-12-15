/** Database guard rails raise readable messages; row-level-security and constraint errors do not. */
export function friendlyError(message: string): string {
  if (message.includes("row-level security")) {
    return "You do not have permission to do that.";
  }
  if (message.includes("kanban_stages_workspace_name_unique")) {
    return "A stage with that name already exists.";
  }
  if (message.includes("kanban_stages_workspace_position_unique")) {
    return "The stages changed while you were editing. Reload the page and try again.";
  }
  if (message.includes("sprints_dates_order")) {
    return "The end date cannot be before the start date.";
  }
  if (message.includes("epics_title_length")) {
    return "The epic name must be between 1 and 80 characters.";
  }
  if (message.includes("epics_description_length")) {
    return "The epic description is too long.";
  }
  if (message.includes("tickets_description_length")) {
    return "The description is too long to save. Apply supabase/migrations/20261215150000_ticket_description_limit.sql in the Supabase SQL Editor, then try again.";
  }
  if (message.includes("epics_color_format") || message.includes("tags_color_format")) {
    return "Choose a colour from the list.";
  }
  if (message.includes("sprint_groups_workspace_lower_name_unique")) {
    return "A sprint group with that name already exists.";
  }
  if (message.includes("sprint_groups_name_length")) {
    return "Sprint group names must be between 1 and 40 characters.";
  }
  if (message.includes("violates check constraint")) {
    return "That value is not allowed. Check the lengths and dates and try again.";
  }
  return message;
}

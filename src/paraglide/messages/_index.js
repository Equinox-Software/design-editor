/* eslint-disable */
import { getLocale, experimentalStaticLocale } from "../runtime.js"

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */
/** @typedef {{}} Accessibility_CloseInputs */
/** @typedef {{}} Accessibility_EmptyInputs */
/** @typedef {{}} Accessibility_IssueInputs */
/** @typedef {{}} Accessibility_IssuesInputs */
/** @typedef {{}} Accessibility_NextInputs */
/** @typedef {{}} Accessibility_PrevInputs */
/** @typedef {{}} Accessibility_PreviewInputs */
/** @typedef {{}} Accessibility_StopInputs */
/** @typedef {{}} Accessibility_StopsInputs */
/** @typedef {{ stops: NonNullable<unknown>, stopWord: NonNullable<unknown>, issues: NonNullable<unknown>, issueWord: NonNullable<unknown> }} Accessibility_SummaryInputs */
/** @typedef {{}} Add_CommentInputs */
/** @typedef {{}} Add_FrameInputs */
/** @typedef {{}} Add_TokenInputs */
/** @typedef {{}} AgentInputs */
/** @typedef {{}} Agent_AcceptInputs */
/** @typedef {{ name: NonNullable<unknown> }} Agent_Apply_AriaInputs */
/** @typedef {{}} Agent_Attach_TagInputs */
/** @typedef {{}} Agent_BuiltinInputs */
/** @typedef {{ target: NonNullable<unknown> }} Agent_Cannot_DoInputs */
/** @typedef {{}} Agent_Done_StatusInputs */
/** @typedef {{}} Agent_Hint_SelectionInputs */
/** @typedef {{}} Agent_Hint_Selection_T3Inputs */
/** @typedef {{}} Agent_Hint_TaggedInputs */
/** @typedef {{}} Agent_Hint_Tagged_T3Inputs */
/** @typedef {{}} Agent_History_AppliedInputs */
/** @typedef {{}} Agent_History_ChangedInputs */
/** @typedef {{}} Agent_History_MissingInputs */
/** @typedef {{}} Agent_History_No_FitInputs */
/** @typedef {{}} Agent_History_RevertedInputs */
/** @typedef {{}} Agent_History_Saved_TaskInputs */
/** @typedef {{ count: NonNullable<unknown> }} Agent_History_SessionInputs */
/** @typedef {{}} Agent_History_Show_LayerInputs */
/** @typedef {{}} Agent_History_Show_LayersInputs */
/** @typedef {{}} Agent_History_Task_SavedInputs */
/** @typedef {{ title: NonNullable<unknown> }} Agent_History_UndidInputs */
/** @typedef {{ title: NonNullable<unknown> }} Agent_History_Undid_LabelInputs */
/** @typedef {{}} Agent_History_UndoInputs */
/** @typedef {{}} Agent_Include_CommentsInputs */
/** @typedef {{}} Agent_Input_PlaceholderInputs */
/** @typedef {{}} Agent_MessageInputs */
/** @typedef {{}} Agent_Open_T3Inputs */
/** @typedef {{}} Agent_PickInputs */
/** @typedef {{}} Agent_Pick_TitleInputs */
/** @typedef {{ count: NonNullable<unknown> }} Agent_Preview_Applied_ManyInputs */
/** @typedef {{}} Agent_Preview_Applied_OneInputs */
/** @typedef {{ changes: NonNullable<unknown>, count: NonNullable<unknown> }} Agent_Preview_Applied_SkippedInputs */
/** @typedef {{ changes: NonNullable<unknown> }} Agent_Preview_Applied_UndoInputs */
/** @typedef {{ count: NonNullable<unknown> }} Agent_Preview_ApplyInputs */
/** @typedef {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} Agent_Preview_Apply_OfInputs */
/** @typedef {{}} Agent_Preview_Apply_TitleInputs */
/** @typedef {{}} Agent_Preview_DiscardInputs */
/** @typedef {{}} Agent_Preview_DiscardedInputs */
/** @typedef {{}} Agent_Preview_DoneInputs */
/** @typedef {{}} Agent_Preview_No_Longer_FitInputs */
/** @typedef {{}} Agent_Preview_NoteInputs */
/** @typedef {{}} Agent_Preview_Nothing_To_ApplyInputs */
/** @typedef {{}} Agent_Preview_ResolveInputs */
/** @typedef {{}} Agent_Preview_ResolvedInputs */
/** @typedef {{}} Agent_Preview_To_ReviewInputs */
/** @typedef {{}} Agent_RejectInputs */
/** @typedef {{ name: NonNullable<unknown> }} Agent_Reject_AriaInputs */
/** @typedef {{}} Agent_Save_TaskInputs */
/** @typedef {{ target: NonNullable<unknown> }} Agent_Saved_OnInputs */
/** @typedef {{}} Agent_Saved_Task_TitleInputs */
/** @typedef {{ label: NonNullable<unknown> }} Agent_Starter_AriaInputs */
/** @typedef {{}} Agent_Starter_ContrastInputs */
/** @typedef {{}} Agent_Starter_Contrast_TitleInputs */
/** @typedef {{}} Agent_Starter_EmptyInputs */
/** @typedef {{}} Agent_Starter_Empty_TitleInputs */
/** @typedef {{}} Agent_Starter_RenameInputs */
/** @typedef {{}} Agent_Starter_Rename_TitleInputs */
/** @typedef {{}} Agent_Starter_ResponsiveInputs */
/** @typedef {{}} Agent_Starter_Responsive_TitleInputs */
/** @typedef {{}} Agent_TargetInputs */
/** @typedef {{ count: NonNullable<unknown> }} Agent_Task_CountInputs */
/** @typedef {{}} Agent_Task_Count_OneInputs */
/** @typedef {{}} Agent_Task_DoneInputs */
/** @typedef {{}} Agent_Task_HistoryInputs */
/** @typedef {{}} Agent_Task_History_HeadingInputs */
/** @typedef {{ target: NonNullable<unknown> }} Agent_Task_Saved_ReplyInputs */
/** @typedef {{}} Agent_Task_SendInputs */
/** @typedef {{}} Agent_Task_TitleInputs */
/** @typedef {{}} Agent_Task_WordInputs */
/** @typedef {{}} Agent_Tasks_WordInputs */
/** @typedef {{}} Agent_Thread_FinishedInputs */
/** @typedef {{}} Agent_Thread_Go_OnInputs */
/** @typedef {{ label: NonNullable<unknown> }} Agent_Thread_NewInputs */
/** @typedef {{}} Agent_Thread_New_GroupInputs */
/** @typedef {{ error: NonNullable<unknown> }} Agent_Thread_StoppedInputs */
/** @typedef {{}} Agent_Thread_WaitingInputs */
/** @typedef {{}} Agent_Thread_WorkingInputs */
/** @typedef {{ name: NonNullable<unknown> }} Agent_Untag_UnknownInputs */
/** @typedef {{}} Agent_Waiting_StatusInputs */
/** @typedef {{}} Agent_Working_StatusInputs */
/** @typedef {{}} Agent_Write_FirstInputs */
/** @typedef {{}} Align_BottomInputs */
/** @typedef {{}} Align_HcenterInputs */
/** @typedef {{}} Align_LeftInputs */
/** @typedef {{}} Align_RightInputs */
/** @typedef {{}} Align_ToolbarInputs */
/** @typedef {{}} Align_TopInputs */
/** @typedef {{}} Align_VcenterInputs */
/** @typedef {{}} App_TitleInputs */
/** @typedef {{}} ApplyInputs */
/** @typedef {{}} Apply_To_CanvasInputs */
/** @typedef {{}} BackInputs */
/** @typedef {{}} Back_To_SettingsInputs */
/** @typedef {{}} Back_To_Settings_LabelInputs */
/** @typedef {{}} CancelInputs */
/** @typedef {{}} CaptureInputs */
/** @typedef {{}} Capture_BoxInputs */
/** @typedef {{}} Capture_FullInputs */
/** @typedef {{}} Capture_OptionsInputs */
/** @typedef {{}} Capture_RecordInputs */
/** @typedef {{}} ChangesInputs */
/** @typedef {{}} ChecksInputs */
/** @typedef {{}} Checks_All_ClearInputs */
/** @typedef {{}} Checks_ApplyInputs */
/** @typedef {{}} Checks_Checked_AreasInputs */
/** @typedef {{}} Checks_ErrorInputs */
/** @typedef {{}} Checks_Error_ManyInputs */
/** @typedef {{}} Checks_Error_OneInputs */
/** @typedef {{}} Checks_Finding_ManyInputs */
/** @typedef {{}} Checks_Finding_OneInputs */
/** @typedef {{}} Checks_FixInputs */
/** @typedef {{}} Checks_Fix_AllInputs */
/** @typedef {{ count: NonNullable<unknown> }} Checks_Fix_All_DoneInputs */
/** @typedef {{ label: NonNullable<unknown> }} Checks_Fix_AriaInputs */
/** @typedef {{}} Checks_Group_AccessibilityInputs */
/** @typedef {{}} Checks_Group_ContrastInputs */
/** @typedef {{}} Checks_Group_FlowInputs */
/** @typedef {{}} Checks_Group_LayoutInputs */
/** @typedef {{}} Checks_Group_LibrariesInputs */
/** @typedef {{}} Checks_Group_TargetsInputs */
/** @typedef {{}} Checks_Group_TextInputs */
/** @typedef {{}} Checks_Group_TokensInputs */
/** @typedef {{}} Checks_Group_TranslationsInputs */
/** @typedef {{}} Checks_Group_ViewportsInputs */
/** @typedef {{}} Checks_IssuesInputs */
/** @typedef {{}} Checks_Kind_AccessibilityInputs */
/** @typedef {{}} Checks_Kind_ContrastInputs */
/** @typedef {{}} Checks_Kind_FlowInputs */
/** @typedef {{}} Checks_Kind_LayoutInputs */
/** @typedef {{}} Checks_Kind_LibrariesInputs */
/** @typedef {{}} Checks_Kind_TargetsInputs */
/** @typedef {{}} Checks_Kind_TextInputs */
/** @typedef {{}} Checks_Kind_TokensInputs */
/** @typedef {{}} Checks_Kind_TranslationsInputs */
/** @typedef {{}} Checks_Kind_ViewportsInputs */
/** @typedef {{ count: NonNullable<unknown> }} Checks_More_LayersInputs */
/** @typedef {{}} Checks_Name_ExampleInputs */
/** @typedef {{}} Checks_Name_LayerInputs */
/** @typedef {{}} Checks_Needs_AttentionInputs */
/** @typedef {{ color: NonNullable<unknown> }} Checks_Offer_BackdropInputs */
/** @typedef {{ color: NonNullable<unknown> }} Checks_Offer_ColorInputs */
/** @typedef {{ color: NonNullable<unknown>, count: NonNullable<unknown> }} Checks_Offer_Color_ManyInputs */
/** @typedef {{ height: NonNullable<unknown> }} Checks_Offer_HeightInputs */
/** @typedef {{}} Checks_Offer_MoveInputs */
/** @typedef {{ name: NonNullable<unknown> }} Checks_Offer_RenameInputs */
/** @typedef {{ size: NonNullable<unknown> }} Checks_Offer_SizeInputs */
/** @typedef {{ width: NonNullable<unknown>, height: NonNullable<unknown> }} Checks_Offer_TargetInputs */
/** @typedef {{ token: NonNullable<unknown>, color: NonNullable<unknown> }} Checks_Offer_TokenInputs */
/** @typedef {{ count: NonNullable<unknown> }} Checks_Offer_Token_LayersInputs */
/** @typedef {{ ratio: NonNullable<unknown>, needed: NonNullable<unknown> }} Checks_RatioInputs */
/** @typedef {{}} Checks_Rule_Field_LabelInputs */
/** @typedef {{}} Checks_Rule_Field_Label_HowInputs */
/** @typedef {{}} Checks_Rule_Icon_ContrastInputs */
/** @typedef {{}} Checks_Rule_Icon_Contrast_HowInputs */
/** @typedef {{}} Checks_Rule_Layer_CutInputs */
/** @typedef {{}} Checks_Rule_Layer_Cut_HowInputs */
/** @typedef {{}} Checks_Rule_Layer_OutsideInputs */
/** @typedef {{}} Checks_Rule_Layer_Outside_HowInputs */
/** @typedef {{}} Checks_Rule_Link_NameInputs */
/** @typedef {{}} Checks_Rule_Link_Name_HowInputs */
/** @typedef {{}} Checks_Rule_Link_SameInputs */
/** @typedef {{}} Checks_Rule_Link_Same_HowInputs */
/** @typedef {{}} Checks_Rule_Link_VagueInputs */
/** @typedef {{}} Checks_Rule_Link_Vague_HowInputs */
/** @typedef {{}} Checks_Rule_Picture_NameInputs */
/** @typedef {{}} Checks_Rule_Picture_Name_HowInputs */
/** @typedef {{}} Checks_Rule_Target_SmallInputs */
/** @typedef {{}} Checks_Rule_Target_Small_HowInputs */
/** @typedef {{}} Checks_Rule_Text_ContrastInputs */
/** @typedef {{}} Checks_Rule_Text_Contrast_HowInputs */
/** @typedef {{}} Checks_Rule_Text_CutInputs */
/** @typedef {{}} Checks_Rule_Text_Cut_HowInputs */
/** @typedef {{}} Checks_Rule_Text_Cut_TranslatedInputs */
/** @typedef {{}} Checks_Rule_Text_Cut_Translated_HowInputs */
/** @typedef {{}} Checks_Rule_Text_SmallInputs */
/** @typedef {{}} Checks_Rule_Text_Small_HowInputs */
/** @typedef {{}} Checks_Rule_Token_MissingInputs */
/** @typedef {{}} Checks_Rule_Token_Missing_HowInputs */
/** @typedef {{}} Checks_Show_LayerInputs */
/** @typedef {{}} Checks_WarningInputs */
/** @typedef {{}} Checks_Warning_ManyInputs */
/** @typedef {{}} Checks_Warning_OneInputs */
/** @typedef {{}} Checks_Worth_LookInputs */
/** @typedef {{}} Claude_AtlassianInputs */
/** @typedef {{}} Claude_Atlassian_HintInputs */
/** @typedef {{}} Claude_Atlassian_ReadyInputs */
/** @typedef {{}} Claude_ConnectInputs */
/** @typedef {{}} Claude_ConnectedInputs */
/** @typedef {{}} Claude_ConnectingInputs */
/** @typedef {{}} Claude_MissingInputs */
/** @typedef {{}} Claude_Not_ConnectedInputs */
/** @typedef {{}} Claude_OtherInputs */
/** @typedef {{}} Claude_ReadyInputs */
/** @typedef {{}} Claude_SlateInputs */
/** @typedef {{}} Claude_Slate_HintInputs */
/** @typedef {{}} Claude_TryInputs */
/** @typedef {{}} Claude_TryingInputs */
/** @typedef {{}} Claude_UpdateInputs */
/** @typedef {{ tools: NonNullable<unknown>, ms: NonNullable<unknown> }} Claude_WorksInputs */
/** @typedef {{}} ClearInputs */
/** @typedef {{}} Clear_Recovery_TitleInputs */
/** @typedef {{}} CloseInputs */
/** @typedef {{}} Close_AgentInputs */
/** @typedef {{}} Close_HistoryInputs */
/** @typedef {{}} Close_Preview_TitleInputs */
/** @typedef {{}} Close_ProjectsInputs */
/** @typedef {{}} Close_SettingsInputs */
/** @typedef {{}} Close_Theme_ScreensInputs */
/** @typedef {{}} Cmd_AccessibilityInputs */
/** @typedef {{ label: NonNullable<unknown> }} Cmd_Add_ComponentInputs */
/** @typedef {{}} Cmd_Add_Guide_HInputs */
/** @typedef {{}} Cmd_Add_Guide_VInputs */
/** @typedef {{}} Cmd_ChangelogInputs */
/** @typedef {{}} Cmd_Clear_GuidesInputs */
/** @typedef {{}} Cmd_Compare_CodeInputs */
/** @typedef {{}} Cmd_Compare_SavedInputs */
/** @typedef {{}} Cmd_Compare_SizesInputs */
/** @typedef {{}} Cmd_ComponentInputs */
/** @typedef {{}} Cmd_Copy_ReviewInputs */
/** @typedef {{}} Cmd_Copy_ShareInputs */
/** @typedef {{}} Cmd_Copy_StyleInputs */
/** @typedef {{}} Cmd_Create_ComponentInputs */
/** @typedef {{}} Cmd_Detail_ActionInputs */
/** @typedef {{}} Cmd_DocsInputs */
/** @typedef {{}} Cmd_Export_PdfInputs */
/** @typedef {{}} Cmd_Find_ReplaceInputs */
/** @typedef {{}} Cmd_Fit_DesignInputs */
/** @typedef {{}} Cmd_Go_ToInputs */
/** @typedef {{}} Cmd_Hide_OthersInputs */
/** @typedef {{}} Cmd_Import_SvgInputs */
/** @typedef {{ name: NonNullable<unknown> }} Cmd_Insert_CopyInputs */
/** @typedef {{}} Cmd_Link_RequirementInputs */
/** @typedef {{}} Cmd_Lock_SelectionInputs */
/** @typedef {{}} Cmd_New_DesignInputs */
/** @typedef {{}} Cmd_New_ScreenInputs */
/** @typedef {{}} Cmd_Open_ChecksInputs */
/** @typedef {{}} Cmd_Open_FileInputs */
/** @typedef {{}} Cmd_Open_SettingsInputs */
/** @typedef {{}} Cmd_Open_TextsInputs */
/** @typedef {{}} Cmd_Paste_StyleInputs */
/** @typedef {{}} Cmd_PreviewInputs */
/** @typedef {{ label: NonNullable<unknown> }} Cmd_Preview_OnInputs */
/** @typedef {{}} Cmd_ProjectsInputs */
/** @typedef {{}} Cmd_PushInputs */
/** @typedef {{}} Cmd_Replace_ColorInputs */
/** @typedef {{}} Cmd_Reset_HintsInputs */
/** @typedef {{}} Cmd_SaveInputs */
/** @typedef {{}} Cmd_ScreenInputs */
/** @typedef {{}} Cmd_Share_NetworkInputs */
/** @typedef {{}} Cmd_Share_OptionsInputs */
/** @typedef {{}} Cmd_ShortcutsInputs */
/** @typedef {{}} Cmd_Show_AllInputs */
/** @typedef {{}} Cmd_Tag_AgentInputs */
/** @typedef {{}} Cmd_ThemeInputs */
/** @typedef {{}} Cmd_Toggle_PanelsInputs */
/** @typedef {{}} Cmd_Unlock_AllInputs */
/** @typedef {{}} Cmd_Welcome_TourInputs */
/** @typedef {{}} Cmd_Zoom_SelectionInputs */
/** @typedef {{}} CodeInputs */
/** @typedef {{}} Code_TitleInputs */
/** @typedef {{}} Command_PaletteInputs */
/** @typedef {{}} CommentInputs */
/** @typedef {{}} CommentsInputs */
/** @typedef {{ count: NonNullable<unknown> }} Comments_CountInputs */
/** @typedef {{}} Comments_DeleteInputs */
/** @typedef {{}} Comments_Delete_ReplyInputs */
/** @typedef {{}} Comments_Deleted_ReplyInputs */
/** @typedef {{}} Comments_EmptyInputs */
/** @typedef {{}} Comments_Empty_OpenInputs */
/** @typedef {{}} Comments_Empty_ReadonlyInputs */
/** @typedef {{}} Comments_Empty_ResolvedInputs */
/** @typedef {{}} Comments_Filter_AllInputs */
/** @typedef {{}} Comments_Filter_LabelInputs */
/** @typedef {{}} Comments_Filter_OpenInputs */
/** @typedef {{}} Comments_Filter_ResolvedInputs */
/** @typedef {{}} Comments_ReopenInputs */
/** @typedef {{}} Comments_ReplyInputs */
/** @typedef {{ number: NonNullable<unknown> }} Comments_Reply_AriaInputs */
/** @typedef {{}} Comments_Reply_LabelInputs */
/** @typedef {{}} Comments_Reply_PlaceholderInputs */
/** @typedef {{}} Comments_ResolveInputs */
/** @typedef {{}} Component_LookInputs */
/** @typedef {{}} Connect_Checking_AccountInputs */
/** @typedef {{}} Connect_Checking_SiteInputs */
/** @typedef {{ name: NonNullable<unknown> }} Connect_DoneInputs */
/** @typedef {{}} Connect_EmailInputs */
/** @typedef {{}} Connect_FinishInputs */
/** @typedef {{}} Connect_How_CreateInputs */
/** @typedef {{}} Connect_How_OpenInputs */
/** @typedef {{}} Connect_How_PasteInputs */
/** @typedef {{}} Connect_IntroInputs */
/** @typedef {{}} Connect_NextInputs */
/** @typedef {{}} Connect_No_ProjectInputs */
/** @typedef {{}} Connect_No_SiteInputs */
/** @typedef {{}} Connect_Product_NoneInputs */
/** @typedef {{ name: NonNullable<unknown> }} Connect_Product_OffInputs */
/** @typedef {{ name: NonNullable<unknown> }} Connect_Product_OnInputs */
/** @typedef {{}} Connect_RefusedInputs */
/** @typedef {{}} Connect_SafeInputs */
/** @typedef {{}} Connect_Sign_InInputs */
/** @typedef {{}} Connect_SiteInputs */
/** @typedef {{}} Connect_Site_HintInputs */
/** @typedef {{}} Connect_Site_PlaceholderInputs */
/** @typedef {{ project: NonNullable<unknown> }} Connect_Sources_IntroInputs */
/** @typedef {{}} Connect_Step_AccountInputs */
/** @typedef {{}} Connect_Step_SiteInputs */
/** @typedef {{}} Connect_Step_SourcesInputs */
/** @typedef {{}} Connect_TitleInputs */
/** @typedef {{}} Connect_TokenInputs */
/** @typedef {{}} Connect_Token_OpenInputs */
/** @typedef {{}} CopyInputs */
/** @typedef {{}} Copy_CssInputs */
/** @typedef {{}} CustomInputs */
/** @typedef {{}} DarkInputs */
/** @typedef {{}} Data_SchemaInputs */
/** @typedef {{}} Design_CanvasInputs */
/** @typedef {{}} Device_AddInputs */
/** @typedef {{}} Device_Add_OptionInputs */
/** @typedef {{ label: NonNullable<unknown> }} Device_HeightInputs */
/** @typedef {{}} Device_NameInputs */
/** @typedef {{}} Device_Other_SizeInputs */
/** @typedef {{}} Device_Own_NameInputs */
/** @typedef {{ label: NonNullable<unknown> }} Device_RemoveInputs */
/** @typedef {{}} Device_ResetInputs */
/** @typedef {{ label: NonNullable<unknown> }} Device_TurnInputs */
/** @typedef {{}} Device_Turn_TitleInputs */
/** @typedef {{ label: NonNullable<unknown> }} Device_WidthInputs */
/** @typedef {{}} Dialog_CancelInputs */
/** @typedef {{}} Distribute_XInputs */
/** @typedef {{}} Distribute_YInputs */
/** @typedef {{}} Doc_AllInputs */
/** @typedef {{}} Doc_CloseInputs */
/** @typedef {{}} Doc_ColorsInputs */
/** @typedef {{}} Doc_CommentsInputs */
/** @typedef {{}} Doc_Comments_AllInputs */
/** @typedef {{}} Doc_Comments_NoneInputs */
/** @typedef {{}} Doc_Comments_OpenInputs */
/** @typedef {{}} Doc_DownloadInputs */
/** @typedef {{}} Doc_Export_TitleInputs */
/** @typedef {{ name: NonNullable<unknown> }} Doc_ExportedInputs */
/** @typedef {{}} Doc_LabelInputs */
/** @typedef {{}} Doc_LookingInputs */
/** @typedef {{}} Doc_NavigationInputs */
/** @typedef {{}} Doc_No_ScreensInputs */
/** @typedef {{}} Doc_PresetInputs */
/** @typedef {{}} Doc_Preset_EverythingInputs */
/** @typedef {{}} Doc_Preset_Everything_HintInputs */
/** @typedef {{}} Doc_Preset_HandoffInputs */
/** @typedef {{}} Doc_Preset_Handoff_HintInputs */
/** @typedef {{}} Doc_Preset_PresentationInputs */
/** @typedef {{}} Doc_Preset_Presentation_HintInputs */
/** @typedef {{}} Doc_Preset_ReviewInputs */
/** @typedef {{}} Doc_Preset_Review_HintInputs */
/** @typedef {{}} Doc_Preview_TitleInputs */
/** @typedef {{}} Doc_ScreensInputs */
/** @typedef {{ count: NonNullable<unknown> }} Doc_SelectedInputs */
/** @typedef {{}} Doc_TasksInputs */
/** @typedef {{}} Doc_TypesettingInputs */
/** @typedef {{}} Doc_User_StoriesInputs */
/** @typedef {{}} DocsInputs */
/** @typedef {{}} DocumentationInputs */
/** @typedef {{}} Documentation_PagesInputs */
/** @typedef {{}} Download_BundleInputs */
/** @typedef {{}} Download_RsInputs */
/** @typedef {{}} Download_Ui_JsonInputs */
/** @typedef {{}} Editor_TitleInputs */
/** @typedef {{}} Editor_ViewsInputs */
/** @typedef {{}} Egui_CodeInputs */
/** @typedef {{}} Export_From_CanvasInputs */
/** @typedef {{}} Field_ColorInputs */
/** @typedef {{}} Field_Color_ValueInputs */
/** @typedef {{ white: NonNullable<unknown>, black: NonNullable<unknown> }} Field_ContrastInputs */
/** @typedef {{}} Field_Contrast_ChooseInputs */
/** @typedef {{ white: NonNullable<unknown>, black: NonNullable<unknown> }} Field_Contrast_PrefixInputs */
/** @typedef {{}} Field_RecentInputs */
/** @typedef {{}} Field_Show_ColorsInputs */
/** @typedef {{}} Field_TokensInputs */
/** @typedef {{}} Field_UsedInputs */
/** @typedef {{}} File_NameInputs */
/** @typedef {{}} Filter_LayersInputs */
/** @typedef {{}} Find_ReplaceInputs */
/** @typedef {{}} Generate_From_CanvasInputs */
/** @typedef {{}} Got_ItInputs */
/** @typedef {{}} Group_ViewsInputs */
/** @typedef {{}} Hint_Checks_CopyInputs */
/** @typedef {{}} Hint_Checks_LabelInputs */
/** @typedef {{}} Hint_Checks_TitleInputs */
/** @typedef {{}} Hint_Icons_CopyInputs */
/** @typedef {{}} Hint_Icons_LabelInputs */
/** @typedef {{}} Hint_Icons_TitleInputs */
/** @typedef {{}} Hint_Live_CopyInputs */
/** @typedef {{}} Hint_Live_LabelInputs */
/** @typedef {{}} Hint_Live_TitleInputs */
/** @typedef {{}} Hint_Preview_CopyInputs */
/** @typedef {{}} Hint_Preview_LabelInputs */
/** @typedef {{}} Hint_Preview_TitleInputs */
/** @typedef {{}} Hint_Screens_CopyInputs */
/** @typedef {{}} Hint_Screens_Copy_TouchInputs */
/** @typedef {{}} Hint_Screens_LabelInputs */
/** @typedef {{}} Hint_Screens_TitleInputs */
/** @typedef {{}} History_ClearedInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Jump_AfterInputs */
/** @typedef {{}} History_Jump_StartInputs */
/** @typedef {{}} History_Nothing_UndoInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Redo_PrefixInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Redo_ToInputs */
/** @typedef {{}} History_RestoreInputs */
/** @typedef {{}} History_Restore_FailedInputs */
/** @typedef {{ time: NonNullable<unknown> }} History_RestoredInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Restored_LabelInputs */
/** @typedef {{}} History_Snapshots_EmptyInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Undo_PrefixInputs */
/** @typedef {{ label: NonNullable<unknown> }} History_Undo_ToInputs */
/** @typedef {{}} Import_Into_CanvasInputs */
/** @typedef {{}} InspectorInputs */
/** @typedef {{}} Inspector_AppearanceInputs */
/** @typedef {{}} Inspector_Center_HInputs */
/** @typedef {{}} Inspector_Center_H_TitleInputs */
/** @typedef {{}} Inspector_Center_VInputs */
/** @typedef {{}} Inspector_Center_V_TitleInputs */
/** @typedef {{}} Inspector_Create_ComponentInputs */
/** @typedef {{}} Inspector_DeleteInputs */
/** @typedef {{}} Inspector_DuplicateInputs */
/** @typedef {{}} Inspector_Empty_HintInputs */
/** @typedef {{}} Inspector_GroupInputs */
/** @typedef {{}} Inspector_Group_TitleInputs */
/** @typedef {{}} Inspector_Layer_NameInputs */
/** @typedef {{ count: NonNullable<unknown> }} Inspector_Layers_CountInputs */
/** @typedef {{}} Inspector_Position_SizeInputs */
/** @typedef {{}} Inspector_RequirementsInputs */
/** @typedef {{}} Intro_Example_OpenedInputs */
/** @typedef {{}} LanguageInputs */
/** @typedef {{}} Language_DeInputs */
/** @typedef {{}} Language_EnInputs */
/** @typedef {{}} Language_FrInputs */
/** @typedef {{}} Language_NlInputs */
/** @typedef {{}} Language_TitleInputs */
/** @typedef {{ layers: NonNullable<unknown> }} Large_DesignInputs */
/** @typedef {{}} Large_Design_DismissInputs */
/** @typedef {{ name: NonNullable<unknown> }} Large_Design_Dismiss_TitleInputs */
/** @typedef {{}} Large_Design_FilterInputs */
/** @typedef {{}} Large_Design_Hide_PanelsInputs */
/** @typedef {{}} Large_Design_NoteInputs */
/** @typedef {{}} LayersInputs */
/** @typedef {{}} Layers_CollapseInputs */
/** @typedef {{}} Layers_EmptyInputs */
/** @typedef {{}} Layers_ExpandInputs */
/** @typedef {{}} Layers_HideInputs */
/** @typedef {{}} Layers_LockInputs */
/** @typedef {{}} Layers_No_MatchInputs */
/** @typedef {{}} Layers_ShowInputs */
/** @typedef {{}} Layers_UnlockInputs */
/** @typedef {{}} Leave_CommentInputs */
/** @typedef {{}} LightInputs */
/** @typedef {{}} Live_Empty_TextInputs */
/** @typedef {{}} Live_Empty_TitleInputs */
/** @typedef {{}} Live_Pick_TitleInputs */
/** @typedef {{}} Live_Selection_HintInputs */
/** @typedef {{}} Live_Show_DotsInputs */
/** @typedef {{}} Live_StylesInputs */
/** @typedef {{}} Live_To_CanvasInputs */
/** @typedef {{}} Live_To_Canvas_TitleInputs */
/** @typedef {{}} Live_Web_AppInputs */
/** @typedef {{}} Look_As_DesignedInputs */
/** @typedef {{}} MenuInputs */
/** @typedef {{}} Menu_Accessibility_PreviewInputs */
/** @typedef {{}} Menu_Bring_ForwardInputs */
/** @typedef {{}} Menu_Comment_HereInputs */
/** @typedef {{}} Menu_Compare_CodeInputs */
/** @typedef {{}} Menu_Compare_SavedInputs */
/** @typedef {{}} Menu_CopyInputs */
/** @typedef {{}} Menu_Copy_ImageInputs */
/** @typedef {{}} Menu_Copy_ReviewInputs */
/** @typedef {{}} Menu_Copy_ShareInputs */
/** @typedef {{}} Menu_Copy_StyleInputs */
/** @typedef {{}} Menu_CutInputs */
/** @typedef {{}} Menu_DeleteInputs */
/** @typedef {{}} Menu_Detach_CopyInputs */
/** @typedef {{}} Menu_Dissolve_ComponentInputs */
/** @typedef {{}} Menu_DuplicateInputs */
/** @typedef {{}} Menu_Export_ImageInputs */
/** @typedef {{}} Menu_Export_PdfInputs */
/** @typedef {{}} Menu_Find_ReplaceInputs */
/** @typedef {{ name: NonNullable<unknown> }} Menu_Go_ComponentInputs */
/** @typedef {{}} Menu_GroupInputs */
/** @typedef {{}} Menu_Group_WarningInputs */
/** @typedef {{}} Menu_Hide_OthersInputs */
/** @typedef {{}} Menu_Hide_PanelsInputs */
/** @typedef {{}} Menu_Hide_SelectionInputs */
/** @typedef {{}} Menu_Keyboard_ShortcutsInputs */
/** @typedef {{}} Menu_Lock_SelectionInputs */
/** @typedef {{}} Menu_Make_StartInputs */
/** @typedef {{}} Menu_New_DesignInputs */
/** @typedef {{}} Menu_Open_FileInputs */
/** @typedef {{}} Menu_Open_ProjectsInputs */
/** @typedef {{}} Menu_PasteInputs */
/** @typedef {{}} Menu_Paste_HereInputs */
/** @typedef {{}} Menu_Paste_StyleInputs */
/** @typedef {{}} Menu_Preview_HereInputs */
/** @typedef {{}} Menu_PushInputs */
/** @typedef {{}} Menu_Reset_CopyInputs */
/** @typedef {{}} Menu_Reset_HintsInputs */
/** @typedef {{}} Menu_Save_FileInputs */
/** @typedef {{}} Menu_Save_ProjectInputs */
/** @typedef {{}} Menu_Screen_HereInputs */
/** @typedef {{}} Menu_Search_EverythingInputs */
/** @typedef {{}} Menu_Select_AllInputs */
/** @typedef {{ name: NonNullable<unknown> }} Menu_Select_LayerInputs */
/** @typedef {{}} Menu_Select_SimilarInputs */
/** @typedef {{}} Menu_Send_BackwardInputs */
/** @typedef {{}} Menu_SettingsInputs */
/** @typedef {{}} Menu_Share_NetworkInputs */
/** @typedef {{}} Menu_Share_OptionsInputs */
/** @typedef {{}} Menu_Show_AllInputs */
/** @typedef {{}} Menu_Show_On_CanvasInputs */
/** @typedef {{}} Menu_Show_PanelsInputs */
/** @typedef {{}} Menu_Show_SelectionInputs */
/** @typedef {{}} Menu_Tag_AgentInputs */
/** @typedef {{}} Menu_Text_HereInputs */
/** @typedef {{}} Menu_UngroupInputs */
/** @typedef {{}} Menu_Unlock_AllInputs */
/** @typedef {{}} Menu_Unlock_SelectionInputs */
/** @typedef {{}} Menu_Version_HistoryInputs */
/** @typedef {{}} Menu_Welcome_TourInputs */
/** @typedef {{}} Menu_Zoom_SelectionInputs */
/** @typedef {{}} Messages_I18nInputs */
/** @typedef {{}} Messages_Json_TitleInputs */
/** @typedef {{}} Messages_Properties_TitleInputs */
/** @typedef {{}} News_ChangedInputs */
/** @typedef {{}} News_FixedInputs */
/** @typedef {{ count: NonNullable<unknown> }} News_MoreInputs */
/** @typedef {{}} News_NewInputs */
/** @typedef {{}} Notify_AgentInputs */
/** @typedef {{}} OpenInputs */
/** @typedef {{}} Open_ChangelogInputs */
/** @typedef {{}} Palette_CloseInputs */
/** @typedef {{}} Palette_NavigateInputs */
/** @typedef {{}} Palette_Nothing_FoundInputs */
/** @typedef {{}} Palette_OpenInputs */
/** @typedef {{}} PickInputs */
/** @typedef {{}} PreviewInputs */
/** @typedef {{}} Preview_AllInputs */
/** @typedef {{}} Preview_All_DevicesInputs */
/** @typedef {{}} Preview_As_DesignedInputs */
/** @typedef {{ label: NonNullable<unknown>, w: NonNullable<unknown>, h: NonNullable<unknown> }} Preview_CaptionInputs */
/** @typedef {{}} Preview_CustomInputs */
/** @typedef {{ count: NonNullable<unknown> }} Preview_Cut_OffInputs */
/** @typedef {{}} Preview_DarkInputs */
/** @typedef {{}} Preview_EmptyInputs */
/** @typedef {{}} Preview_LanguageInputs */
/** @typedef {{}} Preview_LightInputs */
/** @typedef {{}} Preview_RegionInputs */
/** @typedef {{}} Preview_ScreenInputs */
/** @typedef {{ names: NonNullable<unknown> }} Preview_Size_TitleInputs */
/** @typedef {{}} Preview_StateInputs */
/** @typedef {{}} Preview_ThemeInputs */
/** @typedef {{}} Preview_TitleInputs */
/** @typedef {{}} Preview_ViewportInputs */
/** @typedef {{}} Preview_Viewport_TitleInputs */
/** @typedef {{}} Preview_WidthInputs */
/** @typedef {{}} Preview_Width_TitleInputs */
/** @typedef {{}} Project_FileInputs */
/** @typedef {{}} Project_Wizard_CloneInputs */
/** @typedef {{}} Project_Wizard_CloningInputs */
/** @typedef {{}} Project_Wizard_CodeInputs */
/** @typedef {{}} Project_Wizard_ConnectInputs */
/** @typedef {{}} Project_Wizard_ConnectingInputs */
/** @typedef {{}} Project_Wizard_CopyingInputs */
/** @typedef {{}} Project_Wizard_CreateInputs */
/** @typedef {{}} Project_Wizard_CreatingInputs */
/** @typedef {{}} Project_Wizard_FolderInputs */
/** @typedef {{}} Project_Wizard_GitInputs */
/** @typedef {{}} Project_Wizard_Hint_CodeInputs */
/** @typedef {{}} Project_Wizard_Hint_FolderInputs */
/** @typedef {{}} Project_Wizard_ImportInputs */
/** @typedef {{}} Project_Wizard_Live_UrlInputs */
/** @typedef {{}} Project_Wizard_LookInputs */
/** @typedef {{}} Project_Wizard_NameInputs */
/** @typedef {{}} Project_Wizard_Need_FolderInputs */
/** @typedef {{}} Project_Wizard_Need_UrlInputs */
/** @typedef {{}} Project_Wizard_NewInputs */
/** @typedef {{}} Project_Wizard_No_MatchInputs */
/** @typedef {{}} Project_Wizard_No_StarterInputs */
/** @typedef {{}} Project_Wizard_ProjectInputs */
/** @typedef {{}} Project_Wizard_Repo_NameInputs */
/** @typedef {{}} Project_Wizard_Repo_UrlInputs */
/** @typedef {{}} Project_Wizard_SearchInputs */
/** @typedef {{}} Project_Wizard_StarterInputs */
/** @typedef {{}} Project_Wizard_Starter_OptionalInputs */
/** @typedef {{}} ProjectsInputs */
/** @typedef {{ count: NonNullable<unknown> }} Projects_Count_ManyInputs */
/** @typedef {{ count: NonNullable<unknown> }} Projects_Count_OneInputs */
/** @typedef {{}} Projects_Empty_CopyInputs */
/** @typedef {{}} Projects_Empty_TitleInputs */
/** @typedef {{}} Projects_ImportInputs */
/** @typedef {{}} Projects_LoadingInputs */
/** @typedef {{}} Projects_NewInputs */
/** @typedef {{}} Projects_Offline_CommandInputs */
/** @typedef {{}} Projects_Offline_TailInputs */
/** @typedef {{}} Projects_Offline_TextInputs */
/** @typedef {{}} Projects_Offline_TitleInputs */
/** @typedef {{}} Projects_RefreshInputs */
/** @typedef {{}} Projects_WorkspaceInputs */
/** @typedef {{ label: NonNullable<unknown> }} Quick_TipInputs */
/** @typedef {{}} Recovery_SnapshotsInputs */
/** @typedef {{}} RedoInputs */
/** @typedef {{ label: NonNullable<unknown>, key: NonNullable<unknown> }} Redo_Named_TitleInputs */
/** @typedef {{ key: NonNullable<unknown> }} Redo_TitleInputs */
/** @typedef {{}} ReloadInputs */
/** @typedef {{}} Reload_PageInputs */
/** @typedef {{}} Req_AddInputs */
/** @typedef {{}} Req_Add_PlaceholderInputs */
/** @typedef {{}} Req_AllInputs */
/** @typedef {{}} Req_Connect_For_TitleInputs */
/** @typedef {{ ref: NonNullable<unknown>, count: NonNullable<unknown> }} Req_Covered_ManyInputs */
/** @typedef {{ ref: NonNullable<unknown> }} Req_Covered_OneInputs */
/** @typedef {{ id: NonNullable<unknown> }} Req_DeleteInputs */
/** @typedef {{}} Req_Delete_HintInputs */
/** @typedef {{}} Req_DesignedInputs */
/** @typedef {{}} Req_DetailsInputs */
/** @typedef {{}} Req_Details_HintInputs */
/** @typedef {{ id: NonNullable<unknown> }} Req_Details_OfInputs */
/** @typedef {{}} Req_Done_WhenInputs */
/** @typedef {{}} Req_GoneInputs */
/** @typedef {{}} Req_GroupInputs */
/** @typedef {{}} Req_Group_NewInputs */
/** @typedef {{ id: NonNullable<unknown> }} Req_Group_OfInputs */
/** @typedef {{}} Req_Group_OptionalInputs */
/** @typedef {{}} Req_Link_CanvasInputs */
/** @typedef {{}} Req_Link_Canvas_HintInputs */
/** @typedef {{}} Req_Link_SelectionInputs */
/** @typedef {{}} Req_Link_Selection_HintInputs */
/** @typedef {{}} Req_NewInputs */
/** @typedef {{}} Req_New_ScreenInputs */
/** @typedef {{}} Req_New_Screen_HintInputs */
/** @typedef {{}} Req_No_EpicInputs */
/** @typedef {{}} Req_NoneInputs */
/** @typedef {{}} Req_None_FitInputs */
/** @typedef {{}} Req_None_FoundInputs */
/** @typedef {{}} Req_None_HintInputs */
/** @typedef {{}} Req_Not_FoundInputs */
/** @typedef {{}} Req_Only_HereInputs */
/** @typedef {{}} Req_OpenInputs */
/** @typedef {{ type: NonNullable<unknown>, place: NonNullable<unknown> }} Req_Open_InInputs */
/** @typedef {{}} Req_OwnInputs */
/** @typedef {{ name: NonNullable<unknown> }} Req_Screen_ExistsInputs */
/** @typedef {{}} Req_SearchInputs */
/** @typedef {{}} Req_Search_LabelInputs */
/** @typedef {{}} Req_ShowInputs */
/** @typedef {{ name: NonNullable<unknown> }} Req_Story_StepInputs */
/** @typedef {{}} Req_TitleInputs */
/** @typedef {{ id: NonNullable<unknown> }} Req_Title_OfInputs */
/** @typedef {{ name: NonNullable<unknown>, ref: NonNullable<unknown> }} Req_UnlinkInputs */
/** @typedef {{}} Req_Write_StepsInputs */
/** @typedef {{}} Req_Write_Steps_HintInputs */
/** @typedef {{}} ResetInputs */
/** @typedef {{}} RestartInputs */
/** @typedef {{}} Restart_TitleInputs */
/** @typedef {{}} ResultsInputs */
/** @typedef {{}} RevertInputs */
/** @typedef {{}} Review_CommentsInputs */
/** @typedef {{}} Review_EditInputs */
/** @typedef {{}} Review_Edit_TitleInputs */
/** @typedef {{}} Role_ButtonInputs */
/** @typedef {{}} Role_ControlInputs */
/** @typedef {{}} Role_FieldInputs */
/** @typedef {{}} Role_LinkInputs */
/** @typedef {{}} Ruler_Left_TitleInputs */
/** @typedef {{}} Ruler_Top_TitleInputs */
/** @typedef {{}} Rust_EguiInputs */
/** @typedef {{}} Save_Autosave_OnInputs */
/** @typedef {{ time: NonNullable<unknown> }} Save_Local_TimeInputs */
/** @typedef {{ time: NonNullable<unknown> }} Save_Local_TitleInputs */
/** @typedef {{}} Save_Local_Title_UnknownInputs */
/** @typedef {{}} Save_Not_LocalInputs */
/** @typedef {{}} Save_Not_Local_TitleInputs */
/** @typedef {{ path: NonNullable<unknown>, time: NonNullable<unknown>, autosave: NonNullable<unknown> }} Save_Project_TitleInputs */
/** @typedef {{}} Save_Saved_ProjectInputs */
/** @typedef {{}} Save_Saved_Project_Not_LocalInputs */
/** @typedef {{}} Save_Saving_LocalInputs */
/** @typedef {{}} Save_Saving_TitleInputs */
/** @typedef {{ label: NonNullable<unknown> }} Save_Status_LabelInputs */
/** @typedef {{}} Save_UnsavedInputs */
/** @typedef {{ path: NonNullable<unknown> }} Save_Unsaved_TitleInputs */
/** @typedef {{}} Saved_LocallyInputs */
/** @typedef {{}} Screens_AddInputs */
/** @typedef {{}} Screens_Add_NameInputs */
/** @typedef {{}} Screens_Add_StateInputs */
/** @typedef {{}} Screens_Add_State_NameInputs */
/** @typedef {{}} Screens_BpmnInputs */
/** @typedef {{}} Screens_ChartInputs */
/** @typedef {{}} Screens_Copy_JsonInputs */
/** @typedef {{}} Screens_Copy_MermaidInputs */
/** @typedef {{}} Screens_Download_BpmnInputs */
/** @typedef {{}} Screens_EmptyInputs */
/** @typedef {{}} Screens_Export_ImageInputs */
/** @typedef {{}} Screens_Export_Image_TitleInputs */
/** @typedef {{}} Screens_From_CodeInputs */
/** @typedef {{}} Screens_HintInputs */
/** @typedef {{}} Screens_MapInputs */
/** @typedef {{}} Screens_StateInputs */
/** @typedef {{}} Screens_TitleInputs */
/** @typedef {{}} Search_CommandsInputs */
/** @typedef {{}} Search_EverythingInputs */
/** @typedef {{}} Selection_ToolbarInputs */
/** @typedef {{}} SendInputs */
/** @typedef {{}} SettingsInputs */
/** @typedef {{}} Settings_Agents_TitleInputs */
/** @typedef {{}} Settings_App_InstallInputs */
/** @typedef {{}} Settings_App_Install_HintInputs */
/** @typedef {{}} Settings_App_TitleInputs */
/** @typedef {{}} Settings_AutosaveInputs */
/** @typedef {{}} Settings_Autosave_HintInputs */
/** @typedef {{}} Settings_Autosave_IntervalInputs */
/** @typedef {{}} Settings_Autosave_Interval_HintInputs */
/** @typedef {{ key: NonNullable<unknown> }} Settings_Autosave_KeyInputs */
/** @typedef {{}} Settings_Big_NudgeInputs */
/** @typedef {{}} Settings_Canvas_TitleInputs */
/** @typedef {{}} Settings_Code_LanguageInputs */
/** @typedef {{}} Settings_Code_Language_HintInputs */
/** @typedef {{}} Settings_Connections_TitleInputs */
/** @typedef {{}} Settings_Copy_CommandInputs */
/** @typedef {{}} Settings_Copy_MessageInputs */
/** @typedef {{}} Settings_Copy_SettingsInputs */
/** @typedef {{}} Settings_Devices_HintInputs */
/** @typedef {{}} Settings_Devices_RowInputs */
/** @typedef {{}} Settings_Devices_TitleInputs */
/** @typedef {{}} Settings_DisplayInputs */
/** @typedef {{}} Settings_Dot_GridInputs */
/** @typedef {{}} Settings_Font_BoldInputs */
/** @typedef {{}} Settings_Font_Bold_ItalicInputs */
/** @typedef {{}} Settings_Font_ChooseInputs */
/** @typedef {{}} Settings_Font_DefaultInputs */
/** @typedef {{}} Settings_Font_DescInputs */
/** @typedef {{}} Settings_Font_ItalicInputs */
/** @typedef {{}} Settings_Font_RegularInputs */
/** @typedef {{}} Settings_Font_TitleInputs */
/** @typedef {{}} Settings_FrameworkInputs */
/** @typedef {{}} Settings_Framework_HintInputs */
/** @typedef {{}} Settings_General_TitleInputs */
/** @typedef {{}} Settings_Git_RepoInputs */
/** @typedef {{}} Settings_Git_Repo_HintInputs */
/** @typedef {{}} Settings_Group_HelpInputs */
/** @typedef {{ site: NonNullable<unknown>, products: NonNullable<unknown> }} Settings_Jira_ConnectedInputs */
/** @typedef {{}} Settings_Jira_RowInputs */
/** @typedef {{}} Settings_Jira_Row_HintInputs */
/** @typedef {{}} Settings_Jira_TitleInputs */
/** @typedef {{}} Settings_Keyboard_TitleInputs */
/** @typedef {{}} Settings_LanguageInputs */
/** @typedef {{}} Settings_Language_DeInputs */
/** @typedef {{}} Settings_Language_EnInputs */
/** @typedef {{}} Settings_Link_ChangelogInputs */
/** @typedef {{}} Settings_Link_DocsInputs */
/** @typedef {{}} Settings_Link_LabelsInputs */
/** @typedef {{}} Settings_Link_Labels_HintInputs */
/** @typedef {{}} Settings_Link_ShortcutsInputs */
/** @typedef {{}} Settings_Link_TourInputs */
/** @typedef {{}} Settings_LookInputs */
/** @typedef {{}} Settings_Look_As_FrameworkInputs */
/** @typedef {{}} Settings_Look_HintInputs */
/** @typedef {{}} Settings_Look_Hint_ProjectInputs */
/** @typedef {{ label: NonNullable<unknown> }} Settings_Mcp_ForInputs */
/** @typedef {{}} Settings_Mcp_OtherInputs */
/** @typedef {{}} Settings_Mcp_Other_HintInputs */
/** @typedef {{}} Settings_Mcp_T3_HintInputs */
/** @typedef {{}} Settings_NavInputs */
/** @typedef {{}} Settings_Notice_ChangesInputs */
/** @typedef {{}} Settings_Notice_Changes_HintInputs */
/** @typedef {{}} Settings_Notify_AgentInputs */
/** @typedef {{}} Settings_Notify_Agent_HintInputs */
/** @typedef {{}} Settings_NudgeInputs */
/** @typedef {{}} Settings_Open_RequirementsInputs */
/** @typedef {{}} Settings_Project_DescInputs */
/** @typedef {{}} Settings_ResetInputs */
/** @typedef {{}} Settings_Reset_AllInputs */
/** @typedef {{}} Settings_Reset_All_NoteInputs */
/** @typedef {{ label: NonNullable<unknown> }} Settings_Reset_OneInputs */
/** @typedef {{}} Settings_Saved_NoteInputs */
/** @typedef {{}} Settings_Saving_TitleInputs */
/** @typedef {{}} Settings_SearchInputs */
/** @typedef {{}} Settings_Search_ClearInputs */
/** @typedef {{ query: NonNullable<unknown> }} Settings_Search_NoneInputs */
/** @typedef {{}} Settings_Snap_CentersInputs */
/** @typedef {{}} Settings_Snap_Centers_HintInputs */
/** @typedef {{}} Settings_Snap_DistanceInputs */
/** @typedef {{}} Settings_Snap_EdgesInputs */
/** @typedef {{}} Settings_Snap_Edges_HintInputs */
/** @typedef {{}} Settings_SnappingInputs */
/** @typedef {{}} Settings_T3Inputs */
/** @typedef {{}} Settings_T3_FoundInputs */
/** @typedef {{}} Settings_T3_HintInputs */
/** @typedef {{}} Settings_T3_MissingInputs */
/** @typedef {{}} Settings_Theme_CustomizeInputs */
/** @typedef {{}} Settings_Theme_HintInputs */
/** @typedef {{}} Share_As_DesignedInputs */
/** @typedef {{}} Share_CommentsInputs */
/** @typedef {{}} Share_CopyInputs */
/** @typedef {{}} Share_Dialog_LabelInputs */
/** @typedef {{}} Share_In_AddressInputs */
/** @typedef {{}} Share_IntroInputs */
/** @typedef {{}} Share_Link_CopiedInputs */
/** @typedef {{}} Share_Link_Copied_LocalInputs */
/** @typedef {{ host: NonNullable<unknown> }} Share_Network_CopiedInputs */
/** @typedef {{}} Share_Network_FailedInputs */
/** @typedef {{}} Share_Network_OffInputs */
/** @typedef {{}} Share_PlayInputs */
/** @typedef {{}} Share_Play_CopiedInputs */
/** @typedef {{}} Share_Play_Copied_LocalInputs */
/** @typedef {{}} Share_Preview_SizeInputs */
/** @typedef {{}} Share_ReviewInputs */
/** @typedef {{}} Share_Review_CopiedInputs */
/** @typedef {{}} Share_Review_Copied_LocalInputs */
/** @typedef {{}} Share_StartInputs */
/** @typedef {{}} Share_TitleInputs */
/** @typedef {{}} Skip_All_TipsInputs */
/** @typedef {{}} Skip_To_CanvasInputs */
/** @typedef {{}} Slate_SourceInputs */
/** @typedef {{}} Starter_PromptsInputs */
/** @typedef {{}} Stop_RecordingInputs */
/** @typedef {{}} Story_Add_StepInputs */
/** @typedef {{}} Story_Add_Step_HintInputs */
/** @typedef {{}} Story_AsInputs */
/** @typedef {{}} Story_As_HintInputs */
/** @typedef {{}} Story_DeleteInputs */
/** @typedef {{}} Story_Delete_AskInputs */
/** @typedef {{}} Story_Delete_ConfirmInputs */
/** @typedef {{}} Story_Delete_HintInputs */
/** @typedef {{ name: NonNullable<unknown> }} Story_Delete_TextInputs */
/** @typedef {{}} Story_DoInputs */
/** @typedef {{ step: NonNullable<unknown> }} Story_Do_AtInputs */
/** @typedef {{}} Story_Draw_FirstInputs */
/** @typedef {{}} Story_EarlierInputs */
/** @typedef {{}} Story_ExpectInputs */
/** @typedef {{ step: NonNullable<unknown> }} Story_Expect_AtInputs */
/** @typedef {{}} Story_GapInputs */
/** @typedef {{ count: NonNullable<unknown> }} Story_GapsInputs */
/** @typedef {{ name: NonNullable<unknown> }} Story_Go_ToInputs */
/** @typedef {{}} Story_LaterInputs */
/** @typedef {{}} Story_NameInputs */
/** @typedef {{}} Story_Name_HintInputs */
/** @typedef {{}} Story_NewInputs */
/** @typedef {{}} Story_No_ScreenInputs */
/** @typedef {{}} Story_NoneInputs */
/** @typedef {{}} Story_PlayInputs */
/** @typedef {{}} Story_Play_HintInputs */
/** @typedef {{}} Story_RecordInputs */
/** @typedef {{}} Story_Record_HintInputs */
/** @typedef {{}} Story_Remove_StepInputs */
/** @typedef {{}} Story_ScreenInputs */
/** @typedef {{ name: NonNullable<unknown> }} Story_Screen_MissingInputs */
/** @typedef {{}} Story_SoInputs */
/** @typedef {{}} Story_So_HintInputs */
/** @typedef {{}} Story_StepInputs */
/** @typedef {{ step: NonNullable<unknown> }} Story_Step_EarlierInputs */
/** @typedef {{ step: NonNullable<unknown> }} Story_Step_LaterInputs */
/** @typedef {{ step: NonNullable<unknown> }} Story_Step_RemoveInputs */
/** @typedef {{ count: NonNullable<unknown> }} Story_StepsInputs */
/** @typedef {{}} Story_TitleInputs */
/** @typedef {{}} Story_WantInputs */
/** @typedef {{}} Story_Want_HintInputs */
/** @typedef {{}} Tab_CanvasInputs */
/** @typedef {{}} Tab_CodeInputs */
/** @typedef {{}} Tab_ComponentsInputs */
/** @typedef {{}} Tab_HistoryInputs */
/** @typedef {{}} Tab_IconsInputs */
/** @typedef {{}} Tab_JsonformsInputs */
/** @typedef {{}} Tab_LibraryInputs */
/** @typedef {{}} Tab_LiveInputs */
/** @typedef {{}} Tab_OverviewInputs */
/** @typedef {{}} Tab_RequirementsInputs */
/** @typedef {{}} Tab_RustInputs */
/** @typedef {{}} Tab_ScreensInputs */
/** @typedef {{}} Tab_TextsInputs */
/** @typedef {{}} Tab_TokensInputs */
/** @typedef {{}} Texts_TranslationsInputs */
/** @typedef {{}} ThemeInputs */
/** @typedef {{}} Theme_Json_AriaInputs */
/** @typedef {{}} Theme_Json_SummaryInputs */
/** @typedef {{}} Theme_ModeInputs */
/** @typedef {{}} Theme_ScreensInputs */
/** @typedef {{}} Toast_All_VisibleInputs */
/** @typedef {{ error: NonNullable<unknown> }} Toast_Could_Not_OpenInputs */
/** @typedef {{}} Toast_Hid_OthersInputs */
/** @typedef {{}} Toast_Hints_ResetInputs */
/** @typedef {{ count: NonNullable<unknown> }} Toast_Layers_LockedInputs */
/** @typedef {{ count: NonNullable<unknown> }} Toast_Layers_UnlockedInputs */
/** @typedef {{ key: NonNullable<unknown> }} Toast_New_DesignInputs */
/** @typedef {{}} Toast_No_LockedInputs */
/** @typedef {{ name: NonNullable<unknown> }} Toast_Opened_FileInputs */
/** @typedef {{}} Toast_Restored_CopiesInputs */
/** @typedef {{ count: NonNullable<unknown> }} Toast_Restored_Copies_ManyInputs */
/** @typedef {{}} Toast_Select_Hide_OthersInputs */
/** @typedef {{}} Toast_Select_To_LockInputs */
/** @typedef {{ count: NonNullable<unknown> }} Toast_Showed_HiddenInputs */
/** @typedef {{}} Tool_CommentInputs */
/** @typedef {{}} Tool_EllipseInputs */
/** @typedef {{}} Tool_FrameInputs */
/** @typedef {{}} Tool_IconInputs */
/** @typedef {{}} Tool_ImageInputs */
/** @typedef {{}} Tool_PanInputs */
/** @typedef {{}} Tool_RectInputs */
/** @typedef {{}} Tool_SelectInputs */
/** @typedef {{}} Tool_TagInputs */
/** @typedef {{}} Tool_TextInputs */
/** @typedef {{}} ToolsInputs */
/** @typedef {{}} Tour_BackInputs */
/** @typedef {{}} Tour_Copy_CanvasInputs */
/** @typedef {{}} Tour_Copy_LayersInputs */
/** @typedef {{}} Tour_Copy_NavigateInputs */
/** @typedef {{}} Tour_Copy_WelcomeInputs */
/** @typedef {{}} Tour_Example_LabelInputs */
/** @typedef {{}} Tour_Example_NoteInputs */
/** @typedef {{}} Tour_NextInputs */
/** @typedef {{ step: NonNullable<unknown>, total: NonNullable<unknown> }} Tour_ProgressInputs */
/** @typedef {{}} Tour_SkipInputs */
/** @typedef {{}} Tour_StartInputs */
/** @typedef {{}} Tour_Tip_DeleteInputs */
/** @typedef {{}} Tour_Tip_NudgeInputs */
/** @typedef {{}} Tour_Tip_PanInputs */
/** @typedef {{}} Tour_Tip_PreviewInputs */
/** @typedef {{}} Tour_Tip_RectInputs */
/** @typedef {{}} Tour_Tip_ReopenInputs */
/** @typedef {{}} Tour_Tip_SelectInputs */
/** @typedef {{}} Tour_Tip_ShortcutsInputs */
/** @typedef {{}} Tour_Tip_UndoInputs */
/** @typedef {{}} Tour_Title_CanvasInputs */
/** @typedef {{}} Tour_Title_LayersInputs */
/** @typedef {{}} Tour_Title_NavigateInputs */
/** @typedef {{}} Tour_Title_WelcomeInputs */
/** @typedef {{}} Track_AlreadyInputs */
/** @typedef {{}} Track_ConnectInputs */
/** @typedef {{}} Track_Connect_HintInputs */
/** @typedef {{}} Track_Connect_TitleInputs */
/** @typedef {{ site: NonNullable<unknown>, name: NonNullable<unknown> }} Track_ConnectedInputs */
/** @typedef {{ source: NonNullable<unknown> }} Track_CutInputs */
/** @typedef {{}} Track_DisconnectInputs */
/** @typedef {{}} Track_FindInputs */
/** @typedef {{ query: NonNullable<unknown> }} Track_Find_NoneInputs */
/** @typedef {{}} Track_Find_PlaceholderInputs */
/** @typedef {{}} Track_LoadingInputs */
/** @typedef {{ count: NonNullable<unknown> }} Track_MoreInputs */
/** @typedef {{ count: NonNullable<unknown> }} Track_More_GroupsInputs */
/** @typedef {{}} Track_Needs_ProjectInputs */
/** @typedef {{ time: NonNullable<unknown> }} Track_Read_AtInputs */
/** @typedef {{}} Track_RefreshInputs */
/** @typedef {{}} Track_Sign_In_AgainInputs */
/** @typedef {{}} Track_Signed_OutInputs */
/** @typedef {{ source: NonNullable<unknown> }} Track_StopInputs */
/** @typedef {{ source: NonNullable<unknown> }} Track_TypedInputs */
/** @typedef {{}} Track_Typed_IssueInputs */
/** @typedef {{}} Track_Typed_PageInputs */
/** @typedef {{}} Track_Typed_ProjectInputs */
/** @typedef {{ reason: NonNullable<unknown> }} Track_UnreadableInputs */
/** @typedef {{}} Ui_SchemaInputs */
/** @typedef {{}} UndoInputs */
/** @typedef {{}} Undo_HistoryInputs */
/** @typedef {{ label: NonNullable<unknown>, key: NonNullable<unknown> }} Undo_Named_TitleInputs */
/** @typedef {{ key: NonNullable<unknown> }} Undo_TitleInputs */
/** @typedef {{}} UntitledInputs */
/** @typedef {{}} Update_AutomaticInputs */
/** @typedef {{}} Update_Automatic_HintInputs */
/** @typedef {{}} Update_CheckInputs */
/** @typedef {{ time: NonNullable<unknown> }} Update_Checked_AtInputs */
/** @typedef {{}} Update_CheckingInputs */
/** @typedef {{}} Update_DownloadingInputs */
/** @typedef {{}} Update_How_DownloadInputs */
/** @typedef {{}} Update_How_PickInputs */
/** @typedef {{}} Update_LaterInputs */
/** @typedef {{}} Update_No_NewsInputs */
/** @typedef {{}} Update_Not_AllowedInputs */
/** @typedef {{}} Update_NowInputs */
/** @typedef {{ date: NonNullable<unknown> }} Update_ReadyInputs */
/** @typedef {{}} Update_ReloadInputs */
/** @typedef {{}} Update_Save_FirstInputs */
/** @typedef {{}} Update_SettingsInputs */
/** @typedef {{}} Update_ShowInputs */
/** @typedef {{}} Update_SourceInputs */
/** @typedef {{}} Update_Source_BranchInputs */
/** @typedef {{}} Update_Source_HintInputs */
/** @typedef {{}} Update_Source_UrlInputs */
/** @typedef {{}} Update_State_AvailableInputs */
/** @typedef {{}} Update_State_CurrentInputs */
/** @typedef {{}} Update_State_UnknownInputs */
/** @typedef {{}} Update_Then_ReloadInputs */
/** @typedef {{}} Update_TitleInputs */
/** @typedef {{}} Update_Trouble_HostInputs */
/** @typedef {{}} Update_Trouble_MismatchInputs */
/** @typedef {{}} Update_Trouble_MissingInputs */
/** @typedef {{}} Update_Trouble_OfflineInputs */
/** @typedef {{}} Update_VersionInputs */
/** @typedef {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} Update_VersionsInputs */
/** @typedef {{}} Update_WritingInputs */
/** @typedef {{}} Update_Wrong_FileInputs */
/** @typedef {{}} Web_App_UrlInputs */
/** @typedef {{}} Whats_NewInputs */
/** @typedef {{}} Whats_New_CloseInputs */
/** @typedef {{}} Whats_New_UpdatedInputs */
/** @typedef {{}} Zoom_InInputs */
/** @typedef {{}} Zoom_In_TitleInputs */
/** @typedef {{}} Zoom_OutInputs */
/** @typedef {{}} Zoom_Out_TitleInputs */
/** @typedef {{}} Zoom_Reset_TitleInputs */
import * as __en from "./en.js"
import * as __de from "./de.js"
/**
* | output |
* | --- |
* | "Close accessibility preview" |
*
* @param {Accessibility_CloseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_close = /** @type {((inputs?: Accessibility_CloseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_CloseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_close(inputs)
	return __en.accessibility_close(inputs)
});
/**
* | output |
* | --- |
* | "No links, buttons or fields yet. Add interactive layers to see their focus order." |
*
* @param {Accessibility_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_empty = /** @type {((inputs?: Accessibility_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_empty(inputs)
	return __en.accessibility_empty(inputs)
});
/**
* | output |
* | --- |
* | "issue" |
*
* @param {Accessibility_IssueInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_issue = /** @type {((inputs?: Accessibility_IssueInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_IssueInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_issue(inputs)
	return __en.accessibility_issue(inputs)
});
/**
* | output |
* | --- |
* | "issues" |
*
* @param {Accessibility_IssuesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_issues = /** @type {((inputs?: Accessibility_IssuesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_IssuesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_issues(inputs)
	return __en.accessibility_issues(inputs)
});
/**
* | output |
* | --- |
* | "Next stop" |
*
* @param {Accessibility_NextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_next = /** @type {((inputs?: Accessibility_NextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_NextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_next(inputs)
	return __en.accessibility_next(inputs)
});
/**
* | output |
* | --- |
* | "Previous stop" |
*
* @param {Accessibility_PrevInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_prev = /** @type {((inputs?: Accessibility_PrevInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_PrevInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_prev(inputs)
	return __en.accessibility_prev(inputs)
});
/**
* | output |
* | --- |
* | "Accessibility preview" |
*
* @param {Accessibility_PreviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_preview = /** @type {((inputs?: Accessibility_PreviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_PreviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_preview(inputs)
	return __en.accessibility_preview(inputs)
});
/**
* | output |
* | --- |
* | "stop" |
*
* @param {Accessibility_StopInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_stop = /** @type {((inputs?: Accessibility_StopInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_StopInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_stop(inputs)
	return __en.accessibility_stop(inputs)
});
/**
* | output |
* | --- |
* | "stops" |
*
* @param {Accessibility_StopsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_stops = /** @type {((inputs?: Accessibility_StopsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_StopsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_stops(inputs)
	return __en.accessibility_stops(inputs)
});
/**
* | output |
* | --- |
* | "{stops} focus {stopWord} · {issues} {issueWord}" |
*
* @param {Accessibility_SummaryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const accessibility_summary = /** @type {((inputs: Accessibility_SummaryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Accessibility_SummaryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.accessibility_summary(inputs)
	return __en.accessibility_summary(inputs)
});
/**
* | output |
* | --- |
* | "Add comment" |
*
* @param {Add_CommentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const add_comment = /** @type {((inputs?: Add_CommentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Add_CommentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.add_comment(inputs)
	return __en.add_comment(inputs)
});
/**
* | output |
* | --- |
* | "Add frame" |
*
* @param {Add_FrameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const add_frame = /** @type {((inputs?: Add_FrameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Add_FrameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.add_frame(inputs)
	return __en.add_frame(inputs)
});
/**
* | output |
* | --- |
* | "Add token" |
*
* @param {Add_TokenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const add_token = /** @type {((inputs?: Add_TokenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Add_TokenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.add_token(inputs)
	return __en.add_token(inputs)
});
/**
* | output |
* | --- |
* | "Agent" |
*
* @param {AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent = /** @type {((inputs?: AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent(inputs)
	return __en.agent(inputs)
});
/**
* | output |
* | --- |
* | "Accept" |
*
* @param {Agent_AcceptInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_accept = /** @type {((inputs?: Agent_AcceptInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_AcceptInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_accept(inputs)
	return __en.agent_accept(inputs)
});
/**
* | output |
* | --- |
* | "Accept {name}" |
*
* @param {Agent_Apply_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_apply_aria = /** @type {((inputs: Agent_Apply_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Apply_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_apply_aria(inputs)
	return __en.agent_apply_aria(inputs)
});
/**
* | output |
* | --- |
* | "At layer" |
*
* @param {Agent_Attach_TagInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_attach_tag = /** @type {((inputs?: Agent_Attach_TagInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Attach_TagInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_attach_tag(inputs)
	return __en.agent_attach_tag(inputs)
});
/**
* | output |
* | --- |
* | "Built-in agent" |
*
* @param {Agent_BuiltinInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_builtin = /** @type {((inputs?: Agent_BuiltinInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_BuiltinInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_builtin(inputs)
	return __en.agent_builtin(inputs)
});
/**
* | output |
* | --- |
* | "I cannot do this myself, so I left it as a task on {target}. It is saved in the design for your coding agent." |
*
* @param {Agent_Cannot_DoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_cannot_do = /** @type {((inputs: Agent_Cannot_DoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Cannot_DoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_cannot_do(inputs)
	return __en.agent_cannot_do(inputs)
});
/**
* | output |
* | --- |
* | "Done" |
*
* @param {Agent_Done_StatusInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_done_status = /** @type {((inputs?: Agent_Done_StatusInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Done_StatusInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_done_status(inputs)
	return __en.agent_done_status(inputs)
});
/**
* | output |
* | --- |
* | "Acts on your selection" |
*
* @param {Agent_Hint_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_hint_selection = /** @type {((inputs?: Agent_Hint_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Hint_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_hint_selection(inputs)
	return __en.agent_hint_selection(inputs)
});
/**
* | output |
* | --- |
* | "With your selection" |
*
* @param {Agent_Hint_Selection_T3Inputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_hint_selection_t3 = /** @type {((inputs?: Agent_Hint_Selection_T3Inputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Hint_Selection_T3Inputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_hint_selection_t3(inputs)
	return __en.agent_hint_selection_t3(inputs)
});
/**
* | output |
* | --- |
* | "Acts on the tagged layers" |
*
* @param {Agent_Hint_TaggedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_hint_tagged = /** @type {((inputs?: Agent_Hint_TaggedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Hint_TaggedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_hint_tagged(inputs)
	return __en.agent_hint_tagged(inputs)
});
/**
* | output |
* | --- |
* | "With the tagged layers" |
*
* @param {Agent_Hint_Tagged_T3Inputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_hint_tagged_t3 = /** @type {((inputs?: Agent_Hint_Tagged_T3Inputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Hint_Tagged_T3Inputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_hint_tagged_t3(inputs)
	return __en.agent_hint_tagged_t3(inputs)
});
/**
* | output |
* | --- |
* | "Applied" |
*
* @param {Agent_History_AppliedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_applied = /** @type {((inputs?: Agent_History_AppliedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_AppliedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_applied(inputs)
	return __en.agent_history_applied(inputs)
});
/**
* | output |
* | --- |
* | "Changed the design" |
*
* @param {Agent_History_ChangedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_changed = /** @type {((inputs?: Agent_History_ChangedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_ChangedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_changed(inputs)
	return __en.agent_history_changed(inputs)
});
/**
* | output |
* | --- |
* | "Those layers are not in the design any more" |
*
* @param {Agent_History_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_missing = /** @type {((inputs?: Agent_History_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_missing(inputs)
	return __en.agent_history_missing(inputs)
});
/**
* | output |
* | --- |
* | "Those changes are no longer in the design" |
*
* @param {Agent_History_No_FitInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_no_fit = /** @type {((inputs?: Agent_History_No_FitInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_No_FitInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_no_fit(inputs)
	return __en.agent_history_no_fit(inputs)
});
/**
* | output |
* | --- |
* | "Reverted" |
*
* @param {Agent_History_RevertedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_reverted = /** @type {((inputs?: Agent_History_RevertedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_RevertedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_reverted(inputs)
	return __en.agent_history_reverted(inputs)
});
/**
* | output |
* | --- |
* | "Saved as a task" |
*
* @param {Agent_History_Saved_TaskInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_saved_task = /** @type {((inputs?: Agent_History_Saved_TaskInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_Saved_TaskInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_saved_task(inputs)
	return __en.agent_history_saved_task(inputs)
});
/**
* | output |
* | --- |
* | "{count} this session" |
*
* @param {Agent_History_SessionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_session = /** @type {((inputs: Agent_History_SessionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_SessionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_session(inputs)
	return __en.agent_history_session(inputs)
});
/**
* | output |
* | --- |
* | "Show layer" |
*
* @param {Agent_History_Show_LayerInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_show_layer = /** @type {((inputs?: Agent_History_Show_LayerInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_Show_LayerInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_show_layer(inputs)
	return __en.agent_history_show_layer(inputs)
});
/**
* | output |
* | --- |
* | "Show layers" |
*
* @param {Agent_History_Show_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_show_layers = /** @type {((inputs?: Agent_History_Show_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_Show_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_show_layers(inputs)
	return __en.agent_history_show_layers(inputs)
});
/**
* | output |
* | --- |
* | "Task saved" |
*
* @param {Agent_History_Task_SavedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_task_saved = /** @type {((inputs?: Agent_History_Task_SavedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_Task_SavedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_task_saved(inputs)
	return __en.agent_history_task_saved(inputs)
});
/**
* | output |
* | --- |
* | "Undid {title}" |
*
* @param {Agent_History_UndidInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_undid = /** @type {((inputs: Agent_History_UndidInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_UndidInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_undid(inputs)
	return __en.agent_history_undid(inputs)
});
/**
* | output |
* | --- |
* | "Undid agent: {title}" |
*
* @param {Agent_History_Undid_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_undid_label = /** @type {((inputs: Agent_History_Undid_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_Undid_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_undid_label(inputs)
	return __en.agent_history_undid_label(inputs)
});
/**
* | output |
* | --- |
* | "Undo" |
*
* @param {Agent_History_UndoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_history_undo = /** @type {((inputs?: Agent_History_UndoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_History_UndoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_history_undo(inputs)
	return __en.agent_history_undo(inputs)
});
/**
* | output |
* | --- |
* | "Include comments" |
*
* @param {Agent_Include_CommentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_include_comments = /** @type {((inputs?: Agent_Include_CommentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Include_CommentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_include_comments(inputs)
	return __en.agent_include_comments(inputs)
});
/**
* | output |
* | --- |
* | "Ask the agent to change the design" |
*
* @param {Agent_Input_PlaceholderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_input_placeholder = /** @type {((inputs?: Agent_Input_PlaceholderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Input_PlaceholderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_input_placeholder(inputs)
	return __en.agent_input_placeholder(inputs)
});
/**
* | output |
* | --- |
* | "Message to the agent" |
*
* @param {Agent_MessageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_message = /** @type {((inputs?: Agent_MessageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_MessageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_message(inputs)
	return __en.agent_message(inputs)
});
/**
* | output |
* | --- |
* | "Open in T3 Code" |
*
* @param {Agent_Open_T3Inputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_open_t3 = /** @type {((inputs?: Agent_Open_T3Inputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Open_T3Inputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_open_t3(inputs)
	return __en.agent_open_t3(inputs)
});
/**
* | output |
* | --- |
* | "Tag layers" |
*
* @param {Agent_PickInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_pick = /** @type {((inputs?: Agent_PickInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_PickInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_pick(inputs)
	return __en.agent_pick(inputs)
});
/**
* | output |
* | --- |
* | "Click layers on the canvas to tag them (A)" |
*
* @param {Agent_Pick_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_pick_title = /** @type {((inputs?: Agent_Pick_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Pick_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_pick_title(inputs)
	return __en.agent_pick_title(inputs)
});
/**
* | output |
* | --- |
* | "Applied {count} agent changes" |
*
* @param {Agent_Preview_Applied_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_applied_many = /** @type {((inputs: Agent_Preview_Applied_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Applied_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_applied_many(inputs)
	return __en.agent_preview_applied_many(inputs)
});
/**
* | output |
* | --- |
* | "Applied agent change" |
*
* @param {Agent_Preview_Applied_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_applied_one = /** @type {((inputs?: Agent_Preview_Applied_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Applied_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_applied_one(inputs)
	return __en.agent_preview_applied_one(inputs)
});
/**
* | output |
* | --- |
* | "Applied {changes}, skipped {count}" |
*
* @param {Agent_Preview_Applied_SkippedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_applied_skipped = /** @type {((inputs: Agent_Preview_Applied_SkippedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Applied_SkippedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_applied_skipped(inputs)
	return __en.agent_preview_applied_skipped(inputs)
});
/**
* | output |
* | --- |
* | "Applied {changes} - Undo reverts it" |
*
* @param {Agent_Preview_Applied_UndoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_applied_undo = /** @type {((inputs: Agent_Preview_Applied_UndoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Applied_UndoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_applied_undo(inputs)
	return __en.agent_preview_applied_undo(inputs)
});
/**
* | output |
* | --- |
* | "Apply {count}" |
*
* @param {Agent_Preview_ApplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_apply = /** @type {((inputs: Agent_Preview_ApplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_ApplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_apply(inputs)
	return __en.agent_preview_apply(inputs)
});
/**
* | output |
* | --- |
* | "Apply {count} of {total}" |
*
* @param {Agent_Preview_Apply_OfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_apply_of = /** @type {((inputs: Agent_Preview_Apply_OfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Apply_OfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_apply_of(inputs)
	return __en.agent_preview_apply_of(inputs)
});
/**
* | output |
* | --- |
* | "Applies the chosen changes as one undoable step" |
*
* @param {Agent_Preview_Apply_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_apply_title = /** @type {((inputs?: Agent_Preview_Apply_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Apply_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_apply_title(inputs)
	return __en.agent_preview_apply_title(inputs)
});
/**
* | output |
* | --- |
* | "Discard" |
*
* @param {Agent_Preview_DiscardInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_discard = /** @type {((inputs?: Agent_Preview_DiscardInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_DiscardInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_discard(inputs)
	return __en.agent_preview_discard(inputs)
});
/**
* | output |
* | --- |
* | "Discarded" |
*
* @param {Agent_Preview_DiscardedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_discarded = /** @type {((inputs?: Agent_Preview_DiscardedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_DiscardedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_discarded(inputs)
	return __en.agent_preview_discarded(inputs)
});
/**
* | output |
* | --- |
* | "Done" |
*
* @param {Agent_Preview_DoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_done = /** @type {((inputs?: Agent_Preview_DoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_DoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_done(inputs)
	return __en.agent_preview_done(inputs)
});
/**
* | output |
* | --- |
* | "Those changes no longer fit the design" |
*
* @param {Agent_Preview_No_Longer_FitInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_no_longer_fit = /** @type {((inputs?: Agent_Preview_No_Longer_FitInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_No_Longer_FitInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_no_longer_fit(inputs)
	return __en.agent_preview_no_longer_fit(inputs)
});
/**
* | output |
* | --- |
* | "Preview before applying" |
*
* @param {Agent_Preview_NoteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_note = /** @type {((inputs?: Agent_Preview_NoteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_NoteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_note(inputs)
	return __en.agent_preview_note(inputs)
});
/**
* | output |
* | --- |
* | "Nothing to apply" |
*
* @param {Agent_Preview_Nothing_To_ApplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_nothing_to_apply = /** @type {((inputs?: Agent_Preview_Nothing_To_ApplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_Nothing_To_ApplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_nothing_to_apply(inputs)
	return __en.agent_preview_nothing_to_apply(inputs)
});
/**
* | output |
* | --- |
* | "Resolve" |
*
* @param {Agent_Preview_ResolveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_resolve = /** @type {((inputs?: Agent_Preview_ResolveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_ResolveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_resolve(inputs)
	return __en.agent_preview_resolve(inputs)
});
/**
* | output |
* | --- |
* | "Resolved" |
*
* @param {Agent_Preview_ResolvedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_resolved = /** @type {((inputs?: Agent_Preview_ResolvedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_ResolvedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_resolved(inputs)
	return __en.agent_preview_resolved(inputs)
});
/**
* | output |
* | --- |
* | "To review" |
*
* @param {Agent_Preview_To_ReviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_preview_to_review = /** @type {((inputs?: Agent_Preview_To_ReviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Preview_To_ReviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_preview_to_review(inputs)
	return __en.agent_preview_to_review(inputs)
});
/**
* | output |
* | --- |
* | "Reject" |
*
* @param {Agent_RejectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_reject = /** @type {((inputs?: Agent_RejectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_RejectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_reject(inputs)
	return __en.agent_reject(inputs)
});
/**
* | output |
* | --- |
* | "Reject {name}" |
*
* @param {Agent_Reject_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_reject_aria = /** @type {((inputs: Agent_Reject_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Reject_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_reject_aria(inputs)
	return __en.agent_reject_aria(inputs)
});
/**
* | output |
* | --- |
* | "Save as task" |
*
* @param {Agent_Save_TaskInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_save_task = /** @type {((inputs?: Agent_Save_TaskInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Save_TaskInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_save_task(inputs)
	return __en.agent_save_task(inputs)
});
/**
* | output |
* | --- |
* | "Saved as a task on {target}." |
*
* @param {Agent_Saved_OnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_saved_on = /** @type {((inputs: Agent_Saved_OnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Saved_OnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_saved_on(inputs)
	return __en.agent_saved_on(inputs)
});
/**
* | output |
* | --- |
* | "Saved task" |
*
* @param {Agent_Saved_Task_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_saved_task_title = /** @type {((inputs?: Agent_Saved_Task_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Saved_Task_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_saved_task_title(inputs)
	return __en.agent_saved_task_title(inputs)
});
/**
* | output |
* | --- |
* | "Starter prompt: {label}" |
*
* @param {Agent_Starter_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_aria = /** @type {((inputs: Agent_Starter_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_aria(inputs)
	return __en.agent_starter_aria(inputs)
});
/**
* | output |
* | --- |
* | "Fix contrast issues" |
*
* @param {Agent_Starter_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_contrast = /** @type {((inputs?: Agent_Starter_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_contrast(inputs)
	return __en.agent_starter_contrast(inputs)
});
/**
* | output |
* | --- |
* | "Raises low-contrast text and icons to readable colors" |
*
* @param {Agent_Starter_Contrast_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_contrast_title = /** @type {((inputs?: Agent_Starter_Contrast_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_Contrast_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_contrast_title(inputs)
	return __en.agent_starter_contrast_title(inputs)
});
/**
* | output |
* | --- |
* | "Create a matching empty state" |
*
* @param {Agent_Starter_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_empty = /** @type {((inputs?: Agent_Starter_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_empty(inputs)
	return __en.agent_starter_empty(inputs)
});
/**
* | output |
* | --- |
* | "Adds a centered empty-state card to the selected or first screen" |
*
* @param {Agent_Starter_Empty_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_empty_title = /** @type {((inputs?: Agent_Starter_Empty_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_Empty_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_empty_title(inputs)
	return __en.agent_starter_empty_title(inputs)
});
/**
* | output |
* | --- |
* | "Rename layers meaningfully" |
*
* @param {Agent_Starter_RenameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_rename = /** @type {((inputs?: Agent_Starter_RenameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_RenameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_rename(inputs)
	return __en.agent_starter_rename(inputs)
});
/**
* | output |
* | --- |
* | "Gives generic layer names readable labels from their content" |
*
* @param {Agent_Starter_Rename_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_rename_title = /** @type {((inputs?: Agent_Starter_Rename_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_Rename_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_rename_title(inputs)
	return __en.agent_starter_rename_title(inputs)
});
/**
* | output |
* | --- |
* | "Make this screen responsive" |
*
* @param {Agent_Starter_ResponsiveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_responsive = /** @type {((inputs?: Agent_Starter_ResponsiveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_ResponsiveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_responsive(inputs)
	return __en.agent_starter_responsive(inputs)
});
/**
* | output |
* | --- |
* | "Adds explicit resize rules to the layers of the selected or first screen" |
*
* @param {Agent_Starter_Responsive_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_starter_responsive_title = /** @type {((inputs?: Agent_Starter_Responsive_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Starter_Responsive_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_starter_responsive_title(inputs)
	return __en.agent_starter_responsive_title(inputs)
});
/**
* | output |
* | --- |
* | "Who gets the instruction" |
*
* @param {Agent_TargetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_target = /** @type {((inputs?: Agent_TargetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_TargetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_target(inputs)
	return __en.agent_target(inputs)
});
/**
* | output |
* | --- |
* | "{count} tasks for a coding agent" |
*
* @param {Agent_Task_CountInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_count = /** @type {((inputs: Agent_Task_CountInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_CountInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_count(inputs)
	return __en.agent_task_count(inputs)
});
/**
* | output |
* | --- |
* | "1 task for a coding agent" |
*
* @param {Agent_Task_Count_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_count_one = /** @type {((inputs?: Agent_Task_Count_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_Count_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_count_one(inputs)
	return __en.agent_task_count_one(inputs)
});
/**
* | output |
* | --- |
* | "Done" |
*
* @param {Agent_Task_DoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_done = /** @type {((inputs?: Agent_Task_DoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_DoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_done(inputs)
	return __en.agent_task_done(inputs)
});
/**
* | output |
* | --- |
* | "Agent task history" |
*
* @param {Agent_Task_HistoryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_history = /** @type {((inputs?: Agent_Task_HistoryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_HistoryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_history(inputs)
	return __en.agent_task_history(inputs)
});
/**
* | output |
* | --- |
* | "Task history" |
*
* @param {Agent_Task_History_HeadingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_history_heading = /** @type {((inputs?: Agent_Task_History_HeadingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_History_HeadingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_history_heading(inputs)
	return __en.agent_task_history_heading(inputs)
});
/**
* | output |
* | --- |
* | "Saved as a task on {target}." |
*
* @param {Agent_Task_Saved_ReplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_saved_reply = /** @type {((inputs: Agent_Task_Saved_ReplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_Saved_ReplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_saved_reply(inputs)
	return __en.agent_task_saved_reply(inputs)
});
/**
* | output |
* | --- |
* | "Send to T3 Code" |
*
* @param {Agent_Task_SendInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_send = /** @type {((inputs?: Agent_Task_SendInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_SendInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_send(inputs)
	return __en.agent_task_send(inputs)
});
/**
* | output |
* | --- |
* | "Saves the instruction on the layers, for a coding agent" |
*
* @param {Agent_Task_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_title = /** @type {((inputs?: Agent_Task_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_title(inputs)
	return __en.agent_task_title(inputs)
});
/**
* | output |
* | --- |
* | "Task" |
*
* @param {Agent_Task_WordInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_task_word = /** @type {((inputs?: Agent_Task_WordInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Task_WordInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_task_word(inputs)
	return __en.agent_task_word(inputs)
});
/**
* | output |
* | --- |
* | "Tasks" |
*
* @param {Agent_Tasks_WordInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_tasks_word = /** @type {((inputs?: Agent_Tasks_WordInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Tasks_WordInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_tasks_word(inputs)
	return __en.agent_tasks_word(inputs)
});
/**
* | output |
* | --- |
* | "Finished." |
*
* @param {Agent_Thread_FinishedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_finished = /** @type {((inputs?: Agent_Thread_FinishedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_FinishedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_finished(inputs)
	return __en.agent_thread_finished(inputs)
});
/**
* | output |
* | --- |
* | "Go on in T3 Code" |
*
* @param {Agent_Thread_Go_OnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_go_on = /** @type {((inputs?: Agent_Thread_Go_OnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_Go_OnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_go_on(inputs)
	return __en.agent_thread_go_on(inputs)
});
/**
* | output |
* | --- |
* | "New thread in {label}" |
*
* @param {Agent_Thread_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_new = /** @type {((inputs: Agent_Thread_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_new(inputs)
	return __en.agent_thread_new(inputs)
});
/**
* | output |
* | --- |
* | "New T3 Code thread" |
*
* @param {Agent_Thread_New_GroupInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_new_group = /** @type {((inputs?: Agent_Thread_New_GroupInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_New_GroupInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_new_group(inputs)
	return __en.agent_thread_new_group(inputs)
});
/**
* | output |
* | --- |
* | "T3 Code stopped: {error}" |
*
* @param {Agent_Thread_StoppedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_stopped = /** @type {((inputs: Agent_Thread_StoppedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_StoppedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_stopped(inputs)
	return __en.agent_thread_stopped(inputs)
});
/**
* | output |
* | --- |
* | "The agent has a question. Answer it here or in T3 Code." |
*
* @param {Agent_Thread_WaitingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_waiting = /** @type {((inputs?: Agent_Thread_WaitingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_WaitingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_waiting(inputs)
	return __en.agent_thread_waiting(inputs)
});
/**
* | output |
* | --- |
* | "Working on it in T3 Code…" |
*
* @param {Agent_Thread_WorkingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_thread_working = /** @type {((inputs?: Agent_Thread_WorkingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Thread_WorkingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_thread_working(inputs)
	return __en.agent_thread_working(inputs)
});
/**
* | output |
* | --- |
* | "{name} is not tagged" |
*
* @param {Agent_Untag_UnknownInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_untag_unknown = /** @type {((inputs: Agent_Untag_UnknownInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Untag_UnknownInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_untag_unknown(inputs)
	return __en.agent_untag_unknown(inputs)
});
/**
* | output |
* | --- |
* | "Waiting for you" |
*
* @param {Agent_Waiting_StatusInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_waiting_status = /** @type {((inputs?: Agent_Waiting_StatusInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Waiting_StatusInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_waiting_status(inputs)
	return __en.agent_waiting_status(inputs)
});
/**
* | output |
* | --- |
* | "Working" |
*
* @param {Agent_Working_StatusInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_working_status = /** @type {((inputs?: Agent_Working_StatusInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Working_StatusInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_working_status(inputs)
	return __en.agent_working_status(inputs)
});
/**
* | output |
* | --- |
* | "Write what the coding agent should do first" |
*
* @param {Agent_Write_FirstInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const agent_write_first = /** @type {((inputs?: Agent_Write_FirstInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Agent_Write_FirstInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.agent_write_first(inputs)
	return __en.agent_write_first(inputs)
});
/**
* | output |
* | --- |
* | "Align bottom" |
*
* @param {Align_BottomInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_bottom = /** @type {((inputs?: Align_BottomInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_BottomInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_bottom(inputs)
	return __en.align_bottom(inputs)
});
/**
* | output |
* | --- |
* | "Center horizontally" |
*
* @param {Align_HcenterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_hcenter = /** @type {((inputs?: Align_HcenterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_HcenterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_hcenter(inputs)
	return __en.align_hcenter(inputs)
});
/**
* | output |
* | --- |
* | "Align left" |
*
* @param {Align_LeftInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_left = /** @type {((inputs?: Align_LeftInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_LeftInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_left(inputs)
	return __en.align_left(inputs)
});
/**
* | output |
* | --- |
* | "Align right" |
*
* @param {Align_RightInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_right = /** @type {((inputs?: Align_RightInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_RightInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_right(inputs)
	return __en.align_right(inputs)
});
/**
* | output |
* | --- |
* | "Align and distribute selection" |
*
* @param {Align_ToolbarInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_toolbar = /** @type {((inputs?: Align_ToolbarInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_ToolbarInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_toolbar(inputs)
	return __en.align_toolbar(inputs)
});
/**
* | output |
* | --- |
* | "Align top" |
*
* @param {Align_TopInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_top = /** @type {((inputs?: Align_TopInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_TopInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_top(inputs)
	return __en.align_top(inputs)
});
/**
* | output |
* | --- |
* | "Center vertically" |
*
* @param {Align_VcenterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const align_vcenter = /** @type {((inputs?: Align_VcenterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Align_VcenterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.align_vcenter(inputs)
	return __en.align_vcenter(inputs)
});
/**
* | output |
* | --- |
* | "Slate — design lives next to code" |
*
* @param {App_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const app_title = /** @type {((inputs?: App_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<App_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.app_title(inputs)
	return __en.app_title(inputs)
});
/**
* | output |
* | --- |
* | "Apply" |
*
* @param {ApplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const apply = /** @type {((inputs?: ApplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ApplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.apply(inputs)
	return __en.apply(inputs)
});
/**
* | output |
* | --- |
* | "Apply to canvas" |
*
* @param {Apply_To_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const apply_to_canvas = /** @type {((inputs?: Apply_To_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Apply_To_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.apply_to_canvas(inputs)
	return __en.apply_to_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Back" |
*
* @param {BackInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const back = /** @type {((inputs?: BackInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<BackInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.back(inputs)
	return __en.back(inputs)
});
/**
* | output |
* | --- |
* | "Back to settings" |
*
* @param {Back_To_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const back_to_settings = /** @type {((inputs?: Back_To_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Back_To_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.back_to_settings(inputs)
	return __en.back_to_settings(inputs)
});
/**
* | output |
* | --- |
* | "← Settings" |
*
* @param {Back_To_Settings_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const back_to_settings_label = /** @type {((inputs?: Back_To_Settings_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Back_To_Settings_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.back_to_settings_label(inputs)
	return __en.back_to_settings_label(inputs)
});
/**
* | output |
* | --- |
* | "Cancel" |
*
* @param {CancelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cancel = /** @type {((inputs?: CancelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CancelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cancel(inputs)
	return __en.cancel(inputs)
});
/**
* | output |
* | --- |
* | "Capture" |
*
* @param {CaptureInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const capture = /** @type {((inputs?: CaptureInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CaptureInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.capture(inputs)
	return __en.capture(inputs)
});
/**
* | output |
* | --- |
* | "Draw box screenshot" |
*
* @param {Capture_BoxInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const capture_box = /** @type {((inputs?: Capture_BoxInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Capture_BoxInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.capture_box(inputs)
	return __en.capture_box(inputs)
});
/**
* | output |
* | --- |
* | "Full page screenshot" |
*
* @param {Capture_FullInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const capture_full = /** @type {((inputs?: Capture_FullInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Capture_FullInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.capture_full(inputs)
	return __en.capture_full(inputs)
});
/**
* | output |
* | --- |
* | "Capture options" |
*
* @param {Capture_OptionsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const capture_options = /** @type {((inputs?: Capture_OptionsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Capture_OptionsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.capture_options(inputs)
	return __en.capture_options(inputs)
});
/**
* | output |
* | --- |
* | "Record video" |
*
* @param {Capture_RecordInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const capture_record = /** @type {((inputs?: Capture_RecordInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Capture_RecordInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.capture_record(inputs)
	return __en.capture_record(inputs)
});
/**
* | output |
* | --- |
* | "Changes" |
*
* @param {ChangesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const changes = /** @type {((inputs?: ChangesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ChangesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.changes(inputs)
	return __en.changes(inputs)
});
/**
* | output |
* | --- |
* | "Checks" |
*
* @param {ChecksInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks = /** @type {((inputs?: ChecksInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ChecksInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks(inputs)
	return __en.checks(inputs)
});
/**
* | output |
* | --- |
* | "All clear" |
*
* @param {Checks_All_ClearInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_all_clear = /** @type {((inputs?: Checks_All_ClearInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_All_ClearInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_all_clear(inputs)
	return __en.checks_all_clear(inputs)
});
/**
* | output |
* | --- |
* | "Apply" |
*
* @param {Checks_ApplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_apply = /** @type {((inputs?: Checks_ApplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_ApplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_apply(inputs)
	return __en.checks_apply(inputs)
});
/**
* | output |
* | --- |
* | "Checked areas" |
*
* @param {Checks_Checked_AreasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_checked_areas = /** @type {((inputs?: Checks_Checked_AreasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Checked_AreasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_checked_areas(inputs)
	return __en.checks_checked_areas(inputs)
});
/**
* | output |
* | --- |
* | "Error" |
*
* @param {Checks_ErrorInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_error = /** @type {((inputs?: Checks_ErrorInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_ErrorInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_error(inputs)
	return __en.checks_error(inputs)
});
/**
* | output |
* | --- |
* | "errors" |
*
* @param {Checks_Error_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_error_many = /** @type {((inputs?: Checks_Error_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Error_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_error_many(inputs)
	return __en.checks_error_many(inputs)
});
/**
* | output |
* | --- |
* | "error" |
*
* @param {Checks_Error_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_error_one = /** @type {((inputs?: Checks_Error_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Error_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_error_one(inputs)
	return __en.checks_error_one(inputs)
});
/**
* | output |
* | --- |
* | "findings" |
*
* @param {Checks_Finding_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_finding_many = /** @type {((inputs?: Checks_Finding_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Finding_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_finding_many(inputs)
	return __en.checks_finding_many(inputs)
});
/**
* | output |
* | --- |
* | "finding" |
*
* @param {Checks_Finding_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_finding_one = /** @type {((inputs?: Checks_Finding_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Finding_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_finding_one(inputs)
	return __en.checks_finding_one(inputs)
});
/**
* | output |
* | --- |
* | "Fix" |
*
* @param {Checks_FixInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_fix = /** @type {((inputs?: Checks_FixInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_FixInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_fix(inputs)
	return __en.checks_fix(inputs)
});
/**
* | output |
* | --- |
* | "Fix all" |
*
* @param {Checks_Fix_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_fix_all = /** @type {((inputs?: Checks_Fix_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Fix_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_fix_all(inputs)
	return __en.checks_fix_all(inputs)
});
/**
* | output |
* | --- |
* | "Fixed {count} findings" |
*
* @param {Checks_Fix_All_DoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_fix_all_done = /** @type {((inputs: Checks_Fix_All_DoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Fix_All_DoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_fix_all_done(inputs)
	return __en.checks_fix_all_done(inputs)
});
/**
* | output |
* | --- |
* | "Fix: {label}" |
*
* @param {Checks_Fix_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_fix_aria = /** @type {((inputs: Checks_Fix_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Fix_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_fix_aria(inputs)
	return __en.checks_fix_aria(inputs)
});
/**
* | output |
* | --- |
* | "Names for links, pictures and fields that a screen reader can read out." |
*
* @param {Checks_Group_AccessibilityInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_accessibility = /** @type {((inputs?: Checks_Group_AccessibilityInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_AccessibilityInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_accessibility(inputs)
	return __en.checks_group_accessibility(inputs)
});
/**
* | output |
* | --- |
* | "Texts and linked icons against the color behind them (WCAG 2.2 AA)." |
*
* @param {Checks_Group_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_contrast = /** @type {((inputs?: Checks_Group_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_contrast(inputs)
	return __en.checks_group_contrast(inputs)
});
/**
* | output |
* | --- |
* | "Links, start screens and navigation between screens." |
*
* @param {Checks_Group_FlowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_flow = /** @type {((inputs?: Checks_Group_FlowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_FlowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_flow(inputs)
	return __en.checks_group_flow(inputs)
});
/**
* | output |
* | --- |
* | "Layers cut off by, or placed outside, their parent frame." |
*
* @param {Checks_Group_LayoutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_layout = /** @type {((inputs?: Checks_Group_LayoutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_LayoutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_layout(inputs)
	return __en.checks_group_layout(inputs)
});
/**
* | output |
* | --- |
* | "Shared design libraries referenced by this document." |
*
* @param {Checks_Group_LibrariesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_libraries = /** @type {((inputs?: Checks_Group_LibrariesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_LibrariesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_libraries(inputs)
	return __en.checks_group_libraries(inputs)
});
/**
* | output |
* | --- |
* | "Linked layers at least 24 × 24 so they are easy to tap." |
*
* @param {Checks_Group_TargetsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_targets = /** @type {((inputs?: Checks_Group_TargetsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_TargetsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_targets(inputs)
	return __en.checks_group_targets(inputs)
});
/**
* | output |
* | --- |
* | "Readable text sizes, and text that fits inside its box." |
*
* @param {Checks_Group_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_text = /** @type {((inputs?: Checks_Group_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_text(inputs)
	return __en.checks_group_text(inputs)
});
/**
* | output |
* | --- |
* | "Missing design tokens referenced by fills, text or borders." |
*
* @param {Checks_Group_TokensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_tokens = /** @type {((inputs?: Checks_Group_TokensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_TokensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_tokens(inputs)
	return __en.checks_group_tokens(inputs)
});
/**
* | output |
* | --- |
* | "Texts missing in a language, or too long for their box in it." |
*
* @param {Checks_Group_TranslationsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_translations = /** @type {((inputs?: Checks_Group_TranslationsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_TranslationsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_translations(inputs)
	return __en.checks_group_translations(inputs)
});
/**
* | output |
* | --- |
* | "Screens that hold together at phone, tablet and desktop sizes." |
*
* @param {Checks_Group_ViewportsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_group_viewports = /** @type {((inputs?: Checks_Group_ViewportsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Group_ViewportsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_group_viewports(inputs)
	return __en.checks_group_viewports(inputs)
});
/**
* | output |
* | --- |
* | "To improve" |
*
* @param {Checks_IssuesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_issues = /** @type {((inputs?: Checks_IssuesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_IssuesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_issues(inputs)
	return __en.checks_issues(inputs)
});
/**
* | output |
* | --- |
* | "Accessibility" |
*
* @param {Checks_Kind_AccessibilityInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_accessibility = /** @type {((inputs?: Checks_Kind_AccessibilityInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_AccessibilityInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_accessibility(inputs)
	return __en.checks_kind_accessibility(inputs)
});
/**
* | output |
* | --- |
* | "Contrast" |
*
* @param {Checks_Kind_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_contrast = /** @type {((inputs?: Checks_Kind_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_contrast(inputs)
	return __en.checks_kind_contrast(inputs)
});
/**
* | output |
* | --- |
* | "Flow" |
*
* @param {Checks_Kind_FlowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_flow = /** @type {((inputs?: Checks_Kind_FlowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_FlowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_flow(inputs)
	return __en.checks_kind_flow(inputs)
});
/**
* | output |
* | --- |
* | "Layout" |
*
* @param {Checks_Kind_LayoutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_layout = /** @type {((inputs?: Checks_Kind_LayoutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_LayoutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_layout(inputs)
	return __en.checks_kind_layout(inputs)
});
/**
* | output |
* | --- |
* | "Libraries" |
*
* @param {Checks_Kind_LibrariesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_libraries = /** @type {((inputs?: Checks_Kind_LibrariesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_LibrariesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_libraries(inputs)
	return __en.checks_kind_libraries(inputs)
});
/**
* | output |
* | --- |
* | "Targets" |
*
* @param {Checks_Kind_TargetsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_targets = /** @type {((inputs?: Checks_Kind_TargetsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_TargetsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_targets(inputs)
	return __en.checks_kind_targets(inputs)
});
/**
* | output |
* | --- |
* | "Text" |
*
* @param {Checks_Kind_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_text = /** @type {((inputs?: Checks_Kind_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_text(inputs)
	return __en.checks_kind_text(inputs)
});
/**
* | output |
* | --- |
* | "Tokens" |
*
* @param {Checks_Kind_TokensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_tokens = /** @type {((inputs?: Checks_Kind_TokensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_TokensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_tokens(inputs)
	return __en.checks_kind_tokens(inputs)
});
/**
* | output |
* | --- |
* | "Translations" |
*
* @param {Checks_Kind_TranslationsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_translations = /** @type {((inputs?: Checks_Kind_TranslationsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_TranslationsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_translations(inputs)
	return __en.checks_kind_translations(inputs)
});
/**
* | output |
* | --- |
* | "Viewports" |
*
* @param {Checks_Kind_ViewportsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_kind_viewports = /** @type {((inputs?: Checks_Kind_ViewportsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Kind_ViewportsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_kind_viewports(inputs)
	return __en.checks_kind_viewports(inputs)
});
/**
* | output |
* | --- |
* | "{count} more" |
*
* @param {Checks_More_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_more_layers = /** @type {((inputs: Checks_More_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_More_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_more_layers(inputs)
	return __en.checks_more_layers(inputs)
});
/**
* | output |
* | --- |
* | "What does it show or do?" |
*
* @param {Checks_Name_ExampleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_name_example = /** @type {((inputs?: Checks_Name_ExampleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Name_ExampleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_name_example(inputs)
	return __en.checks_name_example(inputs)
});
/**
* | output |
* | --- |
* | "Name of the layer" |
*
* @param {Checks_Name_LayerInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_name_layer = /** @type {((inputs?: Checks_Name_LayerInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Name_LayerInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_name_layer(inputs)
	return __en.checks_name_layer(inputs)
});
/**
* | output |
* | --- |
* | "Needs attention" |
*
* @param {Checks_Needs_AttentionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_needs_attention = /** @type {((inputs?: Checks_Needs_AttentionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Needs_AttentionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_needs_attention(inputs)
	return __en.checks_needs_attention(inputs)
});
/**
* | output |
* | --- |
* | "Change the color behind it to {color}" |
*
* @param {Checks_Offer_BackdropInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_backdrop = /** @type {((inputs: Checks_Offer_BackdropInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_BackdropInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_backdrop(inputs)
	return __en.checks_offer_backdrop(inputs)
});
/**
* | output |
* | --- |
* | "Use {color}" |
*
* @param {Checks_Offer_ColorInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_color = /** @type {((inputs: Checks_Offer_ColorInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_ColorInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_color(inputs)
	return __en.checks_offer_color(inputs)
});
/**
* | output |
* | --- |
* | "Use {color} on these {count} layers" |
*
* @param {Checks_Offer_Color_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_color_many = /** @type {((inputs: Checks_Offer_Color_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_Color_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_color_many(inputs)
	return __en.checks_offer_color_many(inputs)
});
/**
* | output |
* | --- |
* | "Make the box {height}px high" |
*
* @param {Checks_Offer_HeightInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_height = /** @type {((inputs: Checks_Offer_HeightInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_HeightInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_height(inputs)
	return __en.checks_offer_height(inputs)
});
/**
* | output |
* | --- |
* | "Move it inside the frame" |
*
* @param {Checks_Offer_MoveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_move = /** @type {((inputs?: Checks_Offer_MoveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_MoveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_move(inputs)
	return __en.checks_offer_move(inputs)
});
/**
* | output |
* | --- |
* | "Name it “{name}”" |
*
* @param {Checks_Offer_RenameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_rename = /** @type {((inputs: Checks_Offer_RenameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_RenameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_rename(inputs)
	return __en.checks_offer_rename(inputs)
});
/**
* | output |
* | --- |
* | "Set the text to {size}px" |
*
* @param {Checks_Offer_SizeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_size = /** @type {((inputs: Checks_Offer_SizeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_SizeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_size(inputs)
	return __en.checks_offer_size(inputs)
});
/**
* | output |
* | --- |
* | "Resize to {width} × {height}" |
*
* @param {Checks_Offer_TargetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_target = /** @type {((inputs: Checks_Offer_TargetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_TargetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_target(inputs)
	return __en.checks_offer_target(inputs)
});
/**
* | output |
* | --- |
* | "Change {token} to {color}" |
*
* @param {Checks_Offer_TokenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_token = /** @type {((inputs: Checks_Offer_TokenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_TokenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_token(inputs)
	return __en.checks_offer_token(inputs)
});
/**
* | output |
* | --- |
* | "Fixes {count} layers at once" |
*
* @param {Checks_Offer_Token_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_offer_token_layers = /** @type {((inputs: Checks_Offer_Token_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Offer_Token_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_offer_token_layers(inputs)
	return __en.checks_offer_token_layers(inputs)
});
/**
* | output |
* | --- |
* | "{ratio}:1, needs {needed}:1" |
*
* @param {Checks_RatioInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_ratio = /** @type {((inputs: Checks_RatioInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_RatioInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_ratio(inputs)
	return __en.checks_ratio(inputs)
});
/**
* | output |
* | --- |
* | "Field without a label" |
*
* @param {Checks_Rule_Field_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_field_label = /** @type {((inputs?: Checks_Rule_Field_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Field_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_field_label(inputs)
	return __en.checks_rule_field_label(inputs)
});
/**
* | output |
* | --- |
* | "Nobody can tell what to enter. Put a text above it, or name the layer after its content." |
*
* @param {Checks_Rule_Field_Label_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_field_label_how = /** @type {((inputs?: Checks_Rule_Field_Label_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Field_Label_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_field_label_how(inputs)
	return __en.checks_rule_field_label_how(inputs)
});
/**
* | output |
* | --- |
* | "Icon is hard to see" |
*
* @param {Checks_Rule_Icon_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_icon_contrast = /** @type {((inputs?: Checks_Rule_Icon_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Icon_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_icon_contrast(inputs)
	return __en.checks_rule_icon_contrast(inputs)
});
/**
* | output |
* | --- |
* | "It leads somewhere, so it has to stand out from the color behind it." |
*
* @param {Checks_Rule_Icon_Contrast_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_icon_contrast_how = /** @type {((inputs?: Checks_Rule_Icon_Contrast_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Icon_Contrast_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_icon_contrast_how(inputs)
	return __en.checks_rule_icon_contrast_how(inputs)
});
/**
* | output |
* | --- |
* | "Layer is cut off by its frame" |
*
* @param {Checks_Rule_Layer_CutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_layer_cut = /** @type {((inputs?: Checks_Rule_Layer_CutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Layer_CutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_layer_cut(inputs)
	return __en.checks_rule_layer_cut(inputs)
});
/**
* | output |
* | --- |
* | "Fine for decoration. Anything to read or tap should be inside." |
*
* @param {Checks_Rule_Layer_Cut_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_layer_cut_how = /** @type {((inputs?: Checks_Rule_Layer_Cut_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Layer_Cut_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_layer_cut_how(inputs)
	return __en.checks_rule_layer_cut_how(inputs)
});
/**
* | output |
* | --- |
* | "Layer is outside its frame" |
*
* @param {Checks_Rule_Layer_OutsideInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_layer_outside = /** @type {((inputs?: Checks_Rule_Layer_OutsideInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Layer_OutsideInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_layer_outside(inputs)
	return __en.checks_rule_layer_outside(inputs)
});
/**
* | output |
* | --- |
* | "Nobody can see it there." |
*
* @param {Checks_Rule_Layer_Outside_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_layer_outside_how = /** @type {((inputs?: Checks_Rule_Layer_Outside_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Layer_Outside_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_layer_outside_how(inputs)
	return __en.checks_rule_layer_outside_how(inputs)
});
/**
* | output |
* | --- |
* | "Link without a name" |
*
* @param {Checks_Rule_Link_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_name = /** @type {((inputs?: Checks_Rule_Link_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_name(inputs)
	return __en.checks_rule_link_name(inputs)
});
/**
* | output |
* | --- |
* | "A screen reader has nothing to read out. Name the layer after what it does." |
*
* @param {Checks_Rule_Link_Name_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_name_how = /** @type {((inputs?: Checks_Rule_Link_Name_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_Name_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_name_how(inputs)
	return __en.checks_rule_link_name_how(inputs)
});
/**
* | output |
* | --- |
* | "Same text, different target" |
*
* @param {Checks_Rule_Link_SameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_same = /** @type {((inputs?: Checks_Rule_Link_SameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_SameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_same(inputs)
	return __en.checks_rule_link_same(inputs)
});
/**
* | output |
* | --- |
* | "Another link on this screen says the same and leads elsewhere. Tell them apart in their text." |
*
* @param {Checks_Rule_Link_Same_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_same_how = /** @type {((inputs?: Checks_Rule_Link_Same_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_Same_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_same_how(inputs)
	return __en.checks_rule_link_same_how(inputs)
});
/**
* | output |
* | --- |
* | "Link does not say where it leads" |
*
* @param {Checks_Rule_Link_VagueInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_vague = /** @type {((inputs?: Checks_Rule_Link_VagueInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_VagueInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_vague(inputs)
	return __en.checks_rule_link_vague(inputs)
});
/**
* | output |
* | --- |
* | "Heard on its own, the text means nothing. Write what opens, such as “Open the cart”." |
*
* @param {Checks_Rule_Link_Vague_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_link_vague_how = /** @type {((inputs?: Checks_Rule_Link_Vague_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Link_Vague_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_link_vague_how(inputs)
	return __en.checks_rule_link_vague_how(inputs)
});
/**
* | output |
* | --- |
* | "Picture without a description" |
*
* @param {Checks_Rule_Picture_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_picture_name = /** @type {((inputs?: Checks_Rule_Picture_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Picture_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_picture_name(inputs)
	return __en.checks_rule_picture_name(inputs)
});
/**
* | output |
* | --- |
* | "Name the layer after what the picture shows, for people who cannot see it." |
*
* @param {Checks_Rule_Picture_Name_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_picture_name_how = /** @type {((inputs?: Checks_Rule_Picture_Name_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Picture_Name_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_picture_name_how(inputs)
	return __en.checks_rule_picture_name_how(inputs)
});
/**
* | output |
* | --- |
* | "Too small to tap" |
*
* @param {Checks_Rule_Target_SmallInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_target_small = /** @type {((inputs?: Checks_Rule_Target_SmallInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Target_SmallInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_target_small(inputs)
	return __en.checks_rule_target_small(inputs)
});
/**
* | output |
* | --- |
* | "Fingers need at least 24 × 24 pixels." |
*
* @param {Checks_Rule_Target_Small_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_target_small_how = /** @type {((inputs?: Checks_Rule_Target_Small_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Target_Small_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_target_small_how(inputs)
	return __en.checks_rule_target_small_how(inputs)
});
/**
* | output |
* | --- |
* | "Text is hard to read" |
*
* @param {Checks_Rule_Text_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_contrast = /** @type {((inputs?: Checks_Rule_Text_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_contrast(inputs)
	return __en.checks_rule_text_contrast(inputs)
});
/**
* | output |
* | --- |
* | "Its color is too close to the color behind it." |
*
* @param {Checks_Rule_Text_Contrast_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_contrast_how = /** @type {((inputs?: Checks_Rule_Text_Contrast_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_Contrast_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_contrast_how(inputs)
	return __en.checks_rule_text_contrast_how(inputs)
});
/**
* | output |
* | --- |
* | "Text is cut off" |
*
* @param {Checks_Rule_Text_CutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_cut = /** @type {((inputs?: Checks_Rule_Text_CutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_CutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_cut(inputs)
	return __en.checks_rule_text_cut(inputs)
});
/**
* | output |
* | --- |
* | "The box is too low for its text. Make it higher, wider, or shorten the text." |
*
* @param {Checks_Rule_Text_Cut_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_cut_how = /** @type {((inputs?: Checks_Rule_Text_Cut_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_Cut_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_cut_how(inputs)
	return __en.checks_rule_text_cut_how(inputs)
});
/**
* | output |
* | --- |
* | "Translation is cut off" |
*
* @param {Checks_Rule_Text_Cut_TranslatedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_cut_translated = /** @type {((inputs?: Checks_Rule_Text_Cut_TranslatedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_Cut_TranslatedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_cut_translated(inputs)
	return __en.checks_rule_text_cut_translated(inputs)
});
/**
* | output |
* | --- |
* | "It is longer than the original and does not fit the box." |
*
* @param {Checks_Rule_Text_Cut_Translated_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_cut_translated_how = /** @type {((inputs?: Checks_Rule_Text_Cut_Translated_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_Cut_Translated_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_cut_translated_how(inputs)
	return __en.checks_rule_text_cut_translated_how(inputs)
});
/**
* | output |
* | --- |
* | "Text is very small" |
*
* @param {Checks_Rule_Text_SmallInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_small = /** @type {((inputs?: Checks_Rule_Text_SmallInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_SmallInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_small(inputs)
	return __en.checks_rule_text_small(inputs)
});
/**
* | output |
* | --- |
* | "Below 11px it is hard to read on most screens." |
*
* @param {Checks_Rule_Text_Small_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_text_small_how = /** @type {((inputs?: Checks_Rule_Text_Small_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Text_Small_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_text_small_how(inputs)
	return __en.checks_rule_text_small_how(inputs)
});
/**
* | output |
* | --- |
* | "Token does not exist" |
*
* @param {Checks_Rule_Token_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_token_missing = /** @type {((inputs?: Checks_Rule_Token_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Token_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_token_missing(inputs)
	return __en.checks_rule_token_missing(inputs)
});
/**
* | output |
* | --- |
* | "Add it in the Library, or choose another color for the layer." |
*
* @param {Checks_Rule_Token_Missing_HowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_rule_token_missing_how = /** @type {((inputs?: Checks_Rule_Token_Missing_HowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Rule_Token_Missing_HowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_rule_token_missing_how(inputs)
	return __en.checks_rule_token_missing_how(inputs)
});
/**
* | output |
* | --- |
* | "Show the layer" |
*
* @param {Checks_Show_LayerInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_show_layer = /** @type {((inputs?: Checks_Show_LayerInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Show_LayerInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_show_layer(inputs)
	return __en.checks_show_layer(inputs)
});
/**
* | output |
* | --- |
* | "Warning" |
*
* @param {Checks_WarningInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_warning = /** @type {((inputs?: Checks_WarningInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_WarningInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_warning(inputs)
	return __en.checks_warning(inputs)
});
/**
* | output |
* | --- |
* | "warnings" |
*
* @param {Checks_Warning_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_warning_many = /** @type {((inputs?: Checks_Warning_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Warning_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_warning_many(inputs)
	return __en.checks_warning_many(inputs)
});
/**
* | output |
* | --- |
* | "warning" |
*
* @param {Checks_Warning_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_warning_one = /** @type {((inputs?: Checks_Warning_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Warning_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_warning_one(inputs)
	return __en.checks_warning_one(inputs)
});
/**
* | output |
* | --- |
* | "Worth a look" |
*
* @param {Checks_Worth_LookInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const checks_worth_look = /** @type {((inputs?: Checks_Worth_LookInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Checks_Worth_LookInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.checks_worth_look(inputs)
	return __en.checks_worth_look(inputs)
});
/**
* | output |
* | --- |
* | "Read Jira and Confluence" |
*
* @param {Claude_AtlassianInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_atlassian = /** @type {((inputs?: Claude_AtlassianInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_AtlassianInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_atlassian(inputs)
	return __en.claude_atlassian(inputs)
});
/**
* | output |
* | --- |
* | "Atlassian's own server, so that Claude can read a ticket and design for it." |
*
* @param {Claude_Atlassian_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_atlassian_hint = /** @type {((inputs?: Claude_Atlassian_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_Atlassian_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_atlassian_hint(inputs)
	return __en.claude_atlassian_hint(inputs)
});
/**
* | output |
* | --- |
* | "Connected. Sign in once with /mcp in Claude Code." |
*
* @param {Claude_Atlassian_ReadyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_atlassian_ready = /** @type {((inputs?: Claude_Atlassian_ReadyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_Atlassian_ReadyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_atlassian_ready(inputs)
	return __en.claude_atlassian_ready(inputs)
});
/**
* | output |
* | --- |
* | "Connect" |
*
* @param {Claude_ConnectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_connect = /** @type {((inputs?: Claude_ConnectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_ConnectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_connect(inputs)
	return __en.claude_connect(inputs)
});
/**
* | output |
* | --- |
* | "Connected" |
*
* @param {Claude_ConnectedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_connected = /** @type {((inputs?: Claude_ConnectedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_ConnectedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_connected(inputs)
	return __en.claude_connected(inputs)
});
/**
* | output |
* | --- |
* | "Connecting…" |
*
* @param {Claude_ConnectingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_connecting = /** @type {((inputs?: Claude_ConnectingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_ConnectingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_connecting(inputs)
	return __en.claude_connecting(inputs)
});
/**
* | output |
* | --- |
* | "Claude Code is not installed" |
*
* @param {Claude_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_missing = /** @type {((inputs?: Claude_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_missing(inputs)
	return __en.claude_missing(inputs)
});
/**
* | output |
* | --- |
* | "Not connected" |
*
* @param {Claude_Not_ConnectedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_not_connected = /** @type {((inputs?: Claude_Not_ConnectedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_Not_ConnectedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_not_connected(inputs)
	return __en.claude_not_connected(inputs)
});
/**
* | output |
* | --- |
* | "Connected to another copy of Slate" |
*
* @param {Claude_OtherInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_other = /** @type {((inputs?: Claude_OtherInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_OtherInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_other(inputs)
	return __en.claude_other(inputs)
});
/**
* | output |
* | --- |
* | "Connected. New Claude Code sessions have it." |
*
* @param {Claude_ReadyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_ready = /** @type {((inputs?: Claude_ReadyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_ReadyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_ready(inputs)
	return __en.claude_ready(inputs)
});
/**
* | output |
* | --- |
* | "Work on designs" |
*
* @param {Claude_SlateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_slate = /** @type {((inputs?: Claude_SlateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_SlateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_slate(inputs)
	return __en.claude_slate(inputs)
});
/**
* | output |
* | --- |
* | "Lets Claude see what you selected, change layers, check layouts and link requirements." |
*
* @param {Claude_Slate_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_slate_hint = /** @type {((inputs?: Claude_Slate_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_Slate_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_slate_hint(inputs)
	return __en.claude_slate_hint(inputs)
});
/**
* | output |
* | --- |
* | "Test" |
*
* @param {Claude_TryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_try = /** @type {((inputs?: Claude_TryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_TryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_try(inputs)
	return __en.claude_try(inputs)
});
/**
* | output |
* | --- |
* | "Starting the server…" |
*
* @param {Claude_TryingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_trying = /** @type {((inputs?: Claude_TryingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_TryingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_trying(inputs)
	return __en.claude_trying(inputs)
});
/**
* | output |
* | --- |
* | "Use this one" |
*
* @param {Claude_UpdateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_update = /** @type {((inputs?: Claude_UpdateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_UpdateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_update(inputs)
	return __en.claude_update(inputs)
});
/**
* | output |
* | --- |
* | "It works: {tools} tools, ready in {ms} ms" |
*
* @param {Claude_WorksInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const claude_works = /** @type {((inputs: Claude_WorksInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Claude_WorksInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.claude_works(inputs)
	return __en.claude_works(inputs)
});
/**
* | output |
* | --- |
* | "Clear" |
*
* @param {ClearInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const clear = /** @type {((inputs?: ClearInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ClearInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.clear(inputs)
	return __en.clear(inputs)
});
/**
* | output |
* | --- |
* | "Clear all recovery snapshots" |
*
* @param {Clear_Recovery_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const clear_recovery_title = /** @type {((inputs?: Clear_Recovery_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Clear_Recovery_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.clear_recovery_title(inputs)
	return __en.clear_recovery_title(inputs)
});
/**
* | output |
* | --- |
* | "Close" |
*
* @param {CloseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close = /** @type {((inputs?: CloseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CloseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close(inputs)
	return __en.close(inputs)
});
/**
* | output |
* | --- |
* | "Close agent" |
*
* @param {Close_AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_agent = /** @type {((inputs?: Close_AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_agent(inputs)
	return __en.close_agent(inputs)
});
/**
* | output |
* | --- |
* | "Close history" |
*
* @param {Close_HistoryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_history = /** @type {((inputs?: Close_HistoryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_HistoryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_history(inputs)
	return __en.close_history(inputs)
});
/**
* | output |
* | --- |
* | "Close the preview (Esc)" |
*
* @param {Close_Preview_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_preview_title = /** @type {((inputs?: Close_Preview_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_Preview_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_preview_title(inputs)
	return __en.close_preview_title(inputs)
});
/**
* | output |
* | --- |
* | "Close projects" |
*
* @param {Close_ProjectsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_projects = /** @type {((inputs?: Close_ProjectsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_ProjectsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_projects(inputs)
	return __en.close_projects(inputs)
});
/**
* | output |
* | --- |
* | "Close settings" |
*
* @param {Close_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_settings = /** @type {((inputs?: Close_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_settings(inputs)
	return __en.close_settings(inputs)
});
/**
* | output |
* | --- |
* | "Close theme and screens" |
*
* @param {Close_Theme_ScreensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const close_theme_screens = /** @type {((inputs?: Close_Theme_ScreensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Close_Theme_ScreensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.close_theme_screens(inputs)
	return __en.close_theme_screens(inputs)
});
/**
* | output |
* | --- |
* | "Accessibility preview" |
*
* @param {Cmd_AccessibilityInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_accessibility = /** @type {((inputs?: Cmd_AccessibilityInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_AccessibilityInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_accessibility(inputs)
	return __en.cmd_accessibility(inputs)
});
/**
* | output |
* | --- |
* | "Add {label}" |
*
* @param {Cmd_Add_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_add_component = /** @type {((inputs: Cmd_Add_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Add_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_add_component(inputs)
	return __en.cmd_add_component(inputs)
});
/**
* | output |
* | --- |
* | "Add horizontal guide" |
*
* @param {Cmd_Add_Guide_HInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_add_guide_h = /** @type {((inputs?: Cmd_Add_Guide_HInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Add_Guide_HInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_add_guide_h(inputs)
	return __en.cmd_add_guide_h(inputs)
});
/**
* | output |
* | --- |
* | "Add vertical guide" |
*
* @param {Cmd_Add_Guide_VInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_add_guide_v = /** @type {((inputs?: Cmd_Add_Guide_VInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Add_Guide_VInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_add_guide_v(inputs)
	return __en.cmd_add_guide_v(inputs)
});
/**
* | output |
* | --- |
* | "Changelog" |
*
* @param {Cmd_ChangelogInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_changelog = /** @type {((inputs?: Cmd_ChangelogInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ChangelogInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_changelog(inputs)
	return __en.cmd_changelog(inputs)
});
/**
* | output |
* | --- |
* | "Clear guides" |
*
* @param {Cmd_Clear_GuidesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_clear_guides = /** @type {((inputs?: Cmd_Clear_GuidesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Clear_GuidesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_clear_guides(inputs)
	return __en.cmd_clear_guides(inputs)
});
/**
* | output |
* | --- |
* | "Compare with the code" |
*
* @param {Cmd_Compare_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_compare_code = /** @type {((inputs?: Cmd_Compare_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Compare_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_compare_code(inputs)
	return __en.cmd_compare_code(inputs)
});
/**
* | output |
* | --- |
* | "Compare with the saved version" |
*
* @param {Cmd_Compare_SavedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_compare_saved = /** @type {((inputs?: Cmd_Compare_SavedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Compare_SavedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_compare_saved(inputs)
	return __en.cmd_compare_saved(inputs)
});
/**
* | output |
* | --- |
* | "Compare all sizes" |
*
* @param {Cmd_Compare_SizesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_compare_sizes = /** @type {((inputs?: Cmd_Compare_SizesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Compare_SizesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_compare_sizes(inputs)
	return __en.cmd_compare_sizes(inputs)
});
/**
* | output |
* | --- |
* | "Component" |
*
* @param {Cmd_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_component = /** @type {((inputs?: Cmd_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_component(inputs)
	return __en.cmd_component(inputs)
});
/**
* | output |
* | --- |
* | "Copy review link" |
*
* @param {Cmd_Copy_ReviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_copy_review = /** @type {((inputs?: Cmd_Copy_ReviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Copy_ReviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_copy_review(inputs)
	return __en.cmd_copy_review(inputs)
});
/**
* | output |
* | --- |
* | "Copy share link" |
*
* @param {Cmd_Copy_ShareInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_copy_share = /** @type {((inputs?: Cmd_Copy_ShareInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Copy_ShareInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_copy_share(inputs)
	return __en.cmd_copy_share(inputs)
});
/**
* | output |
* | --- |
* | "Copy style" |
*
* @param {Cmd_Copy_StyleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_copy_style = /** @type {((inputs?: Cmd_Copy_StyleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Copy_StyleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_copy_style(inputs)
	return __en.cmd_copy_style(inputs)
});
/**
* | output |
* | --- |
* | "Create component" |
*
* @param {Cmd_Create_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_create_component = /** @type {((inputs?: Cmd_Create_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Create_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_create_component(inputs)
	return __en.cmd_create_component(inputs)
});
/**
* | output |
* | --- |
* | "Action" |
*
* @param {Cmd_Detail_ActionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_detail_action = /** @type {((inputs?: Cmd_Detail_ActionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Detail_ActionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_detail_action(inputs)
	return __en.cmd_detail_action(inputs)
});
/**
* | output |
* | --- |
* | "Documentation" |
*
* @param {Cmd_DocsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_docs = /** @type {((inputs?: Cmd_DocsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_DocsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_docs(inputs)
	return __en.cmd_docs(inputs)
});
/**
* | output |
* | --- |
* | "Export document (PDF)" |
*
* @param {Cmd_Export_PdfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_export_pdf = /** @type {((inputs?: Cmd_Export_PdfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Export_PdfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_export_pdf(inputs)
	return __en.cmd_export_pdf(inputs)
});
/**
* | output |
* | --- |
* | "Find and replace" |
*
* @param {Cmd_Find_ReplaceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_find_replace = /** @type {((inputs?: Cmd_Find_ReplaceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Find_ReplaceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_find_replace(inputs)
	return __en.cmd_find_replace(inputs)
});
/**
* | output |
* | --- |
* | "Fit the design" |
*
* @param {Cmd_Fit_DesignInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_fit_design = /** @type {((inputs?: Cmd_Fit_DesignInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Fit_DesignInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_fit_design(inputs)
	return __en.cmd_fit_design(inputs)
});
/**
* | output |
* | --- |
* | "Go to" |
*
* @param {Cmd_Go_ToInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_go_to = /** @type {((inputs?: Cmd_Go_ToInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Go_ToInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_go_to(inputs)
	return __en.cmd_go_to(inputs)
});
/**
* | output |
* | --- |
* | "Hide other layers" |
*
* @param {Cmd_Hide_OthersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_hide_others = /** @type {((inputs?: Cmd_Hide_OthersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Hide_OthersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_hide_others(inputs)
	return __en.cmd_hide_others(inputs)
});
/**
* | output |
* | --- |
* | "Import SVG as layers" |
*
* @param {Cmd_Import_SvgInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_import_svg = /** @type {((inputs?: Cmd_Import_SvgInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Import_SvgInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_import_svg(inputs)
	return __en.cmd_import_svg(inputs)
});
/**
* | output |
* | --- |
* | "Insert copy of {name}" |
*
* @param {Cmd_Insert_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_insert_copy = /** @type {((inputs: Cmd_Insert_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Insert_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_insert_copy(inputs)
	return __en.cmd_insert_copy(inputs)
});
/**
* | output |
* | --- |
* | "Link a requirement to the selection" |
*
* @param {Cmd_Link_RequirementInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_link_requirement = /** @type {((inputs?: Cmd_Link_RequirementInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Link_RequirementInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_link_requirement(inputs)
	return __en.cmd_link_requirement(inputs)
});
/**
* | output |
* | --- |
* | "Lock selection" |
*
* @param {Cmd_Lock_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_lock_selection = /** @type {((inputs?: Cmd_Lock_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Lock_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_lock_selection(inputs)
	return __en.cmd_lock_selection(inputs)
});
/**
* | output |
* | --- |
* | "New design" |
*
* @param {Cmd_New_DesignInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_new_design = /** @type {((inputs?: Cmd_New_DesignInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_New_DesignInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_new_design(inputs)
	return __en.cmd_new_design(inputs)
});
/**
* | output |
* | --- |
* | "New screen" |
*
* @param {Cmd_New_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_new_screen = /** @type {((inputs?: Cmd_New_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_New_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_new_screen(inputs)
	return __en.cmd_new_screen(inputs)
});
/**
* | output |
* | --- |
* | "Open checks" |
*
* @param {Cmd_Open_ChecksInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_open_checks = /** @type {((inputs?: Cmd_Open_ChecksInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Open_ChecksInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_open_checks(inputs)
	return __en.cmd_open_checks(inputs)
});
/**
* | output |
* | --- |
* | "Open file" |
*
* @param {Cmd_Open_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_open_file = /** @type {((inputs?: Cmd_Open_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Open_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_open_file(inputs)
	return __en.cmd_open_file(inputs)
});
/**
* | output |
* | --- |
* | "Open settings" |
*
* @param {Cmd_Open_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_open_settings = /** @type {((inputs?: Cmd_Open_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Open_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_open_settings(inputs)
	return __en.cmd_open_settings(inputs)
});
/**
* | output |
* | --- |
* | "Open texts and translations" |
*
* @param {Cmd_Open_TextsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_open_texts = /** @type {((inputs?: Cmd_Open_TextsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Open_TextsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_open_texts(inputs)
	return __en.cmd_open_texts(inputs)
});
/**
* | output |
* | --- |
* | "Paste style" |
*
* @param {Cmd_Paste_StyleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_paste_style = /** @type {((inputs?: Cmd_Paste_StyleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Paste_StyleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_paste_style(inputs)
	return __en.cmd_paste_style(inputs)
});
/**
* | output |
* | --- |
* | "Preview the design" |
*
* @param {Cmd_PreviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_preview = /** @type {((inputs?: Cmd_PreviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_PreviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_preview(inputs)
	return __en.cmd_preview(inputs)
});
/**
* | output |
* | --- |
* | "Preview on {label}" |
*
* @param {Cmd_Preview_OnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_preview_on = /** @type {((inputs: Cmd_Preview_OnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Preview_OnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_preview_on(inputs)
	return __en.cmd_preview_on(inputs)
});
/**
* | output |
* | --- |
* | "Projects" |
*
* @param {Cmd_ProjectsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_projects = /** @type {((inputs?: Cmd_ProjectsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ProjectsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_projects(inputs)
	return __en.cmd_projects(inputs)
});
/**
* | output |
* | --- |
* | "Push to the git provider" |
*
* @param {Cmd_PushInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_push = /** @type {((inputs?: Cmd_PushInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_PushInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_push(inputs)
	return __en.cmd_push(inputs)
});
/**
* | output |
* | --- |
* | "Replace a color" |
*
* @param {Cmd_Replace_ColorInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_replace_color = /** @type {((inputs?: Cmd_Replace_ColorInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Replace_ColorInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_replace_color(inputs)
	return __en.cmd_replace_color(inputs)
});
/**
* | output |
* | --- |
* | "Reset feature hints" |
*
* @param {Cmd_Reset_HintsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_reset_hints = /** @type {((inputs?: Cmd_Reset_HintsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Reset_HintsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_reset_hints(inputs)
	return __en.cmd_reset_hints(inputs)
});
/**
* | output |
* | --- |
* | "Save" |
*
* @param {Cmd_SaveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_save = /** @type {((inputs?: Cmd_SaveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_SaveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_save(inputs)
	return __en.cmd_save(inputs)
});
/**
* | output |
* | --- |
* | "Screen" |
*
* @param {Cmd_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_screen = /** @type {((inputs?: Cmd_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_screen(inputs)
	return __en.cmd_screen(inputs)
});
/**
* | output |
* | --- |
* | "Share on local network" |
*
* @param {Cmd_Share_NetworkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_share_network = /** @type {((inputs?: Cmd_Share_NetworkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Share_NetworkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_share_network(inputs)
	return __en.cmd_share_network(inputs)
});
/**
* | output |
* | --- |
* | "Share link options…" |
*
* @param {Cmd_Share_OptionsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_share_options = /** @type {((inputs?: Cmd_Share_OptionsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Share_OptionsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_share_options(inputs)
	return __en.cmd_share_options(inputs)
});
/**
* | output |
* | --- |
* | "Keyboard shortcuts" |
*
* @param {Cmd_ShortcutsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_shortcuts = /** @type {((inputs?: Cmd_ShortcutsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ShortcutsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_shortcuts(inputs)
	return __en.cmd_shortcuts(inputs)
});
/**
* | output |
* | --- |
* | "Show all layers" |
*
* @param {Cmd_Show_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_show_all = /** @type {((inputs?: Cmd_Show_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Show_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_show_all(inputs)
	return __en.cmd_show_all(inputs)
});
/**
* | output |
* | --- |
* | "Tag layers for the agent" |
*
* @param {Cmd_Tag_AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_tag_agent = /** @type {((inputs?: Cmd_Tag_AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Tag_AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_tag_agent(inputs)
	return __en.cmd_tag_agent(inputs)
});
/**
* | output |
* | --- |
* | "Theme and screens" |
*
* @param {Cmd_ThemeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_theme = /** @type {((inputs?: Cmd_ThemeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_ThemeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_theme(inputs)
	return __en.cmd_theme(inputs)
});
/**
* | output |
* | --- |
* | "Show or hide panels" |
*
* @param {Cmd_Toggle_PanelsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_toggle_panels = /** @type {((inputs?: Cmd_Toggle_PanelsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Toggle_PanelsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_toggle_panels(inputs)
	return __en.cmd_toggle_panels(inputs)
});
/**
* | output |
* | --- |
* | "Unlock all layers" |
*
* @param {Cmd_Unlock_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_unlock_all = /** @type {((inputs?: Cmd_Unlock_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Unlock_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_unlock_all(inputs)
	return __en.cmd_unlock_all(inputs)
});
/**
* | output |
* | --- |
* | "Welcome tour" |
*
* @param {Cmd_Welcome_TourInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_welcome_tour = /** @type {((inputs?: Cmd_Welcome_TourInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Welcome_TourInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_welcome_tour(inputs)
	return __en.cmd_welcome_tour(inputs)
});
/**
* | output |
* | --- |
* | "Zoom to selection" |
*
* @param {Cmd_Zoom_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const cmd_zoom_selection = /** @type {((inputs?: Cmd_Zoom_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Cmd_Zoom_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.cmd_zoom_selection(inputs)
	return __en.cmd_zoom_selection(inputs)
});
/**
* | output |
* | --- |
* | "Code" |
*
* @param {CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const code = /** @type {((inputs?: CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.code(inputs)
	return __en.code(inputs)
});
/**
* | output |
* | --- |
* | "Code: Slate, JSONForms and Rust" |
*
* @param {Code_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const code_title = /** @type {((inputs?: Code_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Code_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.code_title(inputs)
	return __en.code_title(inputs)
});
/**
* | output |
* | --- |
* | "Command palette" |
*
* @param {Command_PaletteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const command_palette = /** @type {((inputs?: Command_PaletteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Command_PaletteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.command_palette(inputs)
	return __en.command_palette(inputs)
});
/**
* | output |
* | --- |
* | "Comment" |
*
* @param {CommentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comment = /** @type {((inputs?: CommentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CommentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comment(inputs)
	return __en.comment(inputs)
});
/**
* | output |
* | --- |
* | "Comments" |
*
* @param {CommentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments = /** @type {((inputs?: CommentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CommentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments(inputs)
	return __en.comments(inputs)
});
/**
* | output |
* | --- |
* | "Comments · {count}" |
*
* @param {Comments_CountInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_count = /** @type {((inputs: Comments_CountInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_CountInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_count(inputs)
	return __en.comments_count(inputs)
});
/**
* | output |
* | --- |
* | "Delete" |
*
* @param {Comments_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_delete = /** @type {((inputs?: Comments_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_delete(inputs)
	return __en.comments_delete(inputs)
});
/**
* | output |
* | --- |
* | "Delete reply" |
*
* @param {Comments_Delete_ReplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_delete_reply = /** @type {((inputs?: Comments_Delete_ReplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Delete_ReplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_delete_reply(inputs)
	return __en.comments_delete_reply(inputs)
});
/**
* | output |
* | --- |
* | "Deleted reply" |
*
* @param {Comments_Deleted_ReplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_deleted_reply = /** @type {((inputs?: Comments_Deleted_ReplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Deleted_ReplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_deleted_reply(inputs)
	return __en.comments_deleted_reply(inputs)
});
/**
* | output |
* | --- |
* | "No comments. Pick the comment tool (C) and click the canvas." |
*
* @param {Comments_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_empty = /** @type {((inputs?: Comments_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_empty(inputs)
	return __en.comments_empty(inputs)
});
/**
* | output |
* | --- |
* | "No open comments." |
*
* @param {Comments_Empty_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_empty_open = /** @type {((inputs?: Comments_Empty_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Empty_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_empty_open(inputs)
	return __en.comments_empty_open(inputs)
});
/**
* | output |
* | --- |
* | "No comments on this design." |
*
* @param {Comments_Empty_ReadonlyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_empty_readonly = /** @type {((inputs?: Comments_Empty_ReadonlyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Empty_ReadonlyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_empty_readonly(inputs)
	return __en.comments_empty_readonly(inputs)
});
/**
* | output |
* | --- |
* | "No resolved comments yet." |
*
* @param {Comments_Empty_ResolvedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_empty_resolved = /** @type {((inputs?: Comments_Empty_ResolvedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Empty_ResolvedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_empty_resolved(inputs)
	return __en.comments_empty_resolved(inputs)
});
/**
* | output |
* | --- |
* | "All" |
*
* @param {Comments_Filter_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_filter_all = /** @type {((inputs?: Comments_Filter_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Filter_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_filter_all(inputs)
	return __en.comments_filter_all(inputs)
});
/**
* | output |
* | --- |
* | "Filter comments" |
*
* @param {Comments_Filter_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_filter_label = /** @type {((inputs?: Comments_Filter_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Filter_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_filter_label(inputs)
	return __en.comments_filter_label(inputs)
});
/**
* | output |
* | --- |
* | "Open" |
*
* @param {Comments_Filter_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_filter_open = /** @type {((inputs?: Comments_Filter_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Filter_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_filter_open(inputs)
	return __en.comments_filter_open(inputs)
});
/**
* | output |
* | --- |
* | "Resolved" |
*
* @param {Comments_Filter_ResolvedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_filter_resolved = /** @type {((inputs?: Comments_Filter_ResolvedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Filter_ResolvedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_filter_resolved(inputs)
	return __en.comments_filter_resolved(inputs)
});
/**
* | output |
* | --- |
* | "Reopen" |
*
* @param {Comments_ReopenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_reopen = /** @type {((inputs?: Comments_ReopenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_ReopenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_reopen(inputs)
	return __en.comments_reopen(inputs)
});
/**
* | output |
* | --- |
* | "Reply" |
*
* @param {Comments_ReplyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_reply = /** @type {((inputs?: Comments_ReplyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_ReplyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_reply(inputs)
	return __en.comments_reply(inputs)
});
/**
* | output |
* | --- |
* | "Reply to comment {number}" |
*
* @param {Comments_Reply_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_reply_aria = /** @type {((inputs: Comments_Reply_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Reply_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_reply_aria(inputs)
	return __en.comments_reply_aria(inputs)
});
/**
* | output |
* | --- |
* | "Replied to comment" |
*
* @param {Comments_Reply_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_reply_label = /** @type {((inputs?: Comments_Reply_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Reply_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_reply_label(inputs)
	return __en.comments_reply_label(inputs)
});
/**
* | output |
* | --- |
* | "Reply…" |
*
* @param {Comments_Reply_PlaceholderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_reply_placeholder = /** @type {((inputs?: Comments_Reply_PlaceholderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_Reply_PlaceholderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_reply_placeholder(inputs)
	return __en.comments_reply_placeholder(inputs)
});
/**
* | output |
* | --- |
* | "Resolve" |
*
* @param {Comments_ResolveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const comments_resolve = /** @type {((inputs?: Comments_ResolveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Comments_ResolveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.comments_resolve(inputs)
	return __en.comments_resolve(inputs)
});
/**
* | output |
* | --- |
* | "Component look" |
*
* @param {Component_LookInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const component_look = /** @type {((inputs?: Component_LookInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Component_LookInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.component_look(inputs)
	return __en.component_look(inputs)
});
/**
* | output |
* | --- |
* | "Signing in…" |
*
* @param {Connect_Checking_AccountInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_checking_account = /** @type {((inputs?: Connect_Checking_AccountInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Checking_AccountInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_checking_account(inputs)
	return __en.connect_checking_account(inputs)
});
/**
* | output |
* | --- |
* | "Looking for the site…" |
*
* @param {Connect_Checking_SiteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_checking_site = /** @type {((inputs?: Connect_Checking_SiteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Checking_SiteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_checking_site(inputs)
	return __en.connect_checking_site(inputs)
});
/**
* | output |
* | --- |
* | "Signed in as {name}" |
*
* @param {Connect_DoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_done = /** @type {((inputs: Connect_DoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_DoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_done(inputs)
	return __en.connect_done(inputs)
});
/**
* | output |
* | --- |
* | "Email of your Atlassian account" |
*
* @param {Connect_EmailInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_email = /** @type {((inputs?: Connect_EmailInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_EmailInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_email(inputs)
	return __en.connect_email(inputs)
});
/**
* | output |
* | --- |
* | "Done" |
*
* @param {Connect_FinishInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_finish = /** @type {((inputs?: Connect_FinishInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_FinishInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_finish(inputs)
	return __en.connect_finish(inputs)
});
/**
* | output |
* | --- |
* | "Choose “Create API token”, name it “Slate” and copy it." |
*
* @param {Connect_How_CreateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_how_create = /** @type {((inputs?: Connect_How_CreateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_How_CreateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_how_create(inputs)
	return __en.connect_how_create(inputs)
});
/**
* | output |
* | --- |
* | "Open your token page." |
*
* @param {Connect_How_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_how_open = /** @type {((inputs?: Connect_How_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_How_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_how_open(inputs)
	return __en.connect_how_open(inputs)
});
/**
* | output |
* | --- |
* | "Paste it here." |
*
* @param {Connect_How_PasteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_how_paste = /** @type {((inputs?: Connect_How_PasteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_How_PasteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_how_paste(inputs)
	return __en.connect_how_paste(inputs)
});
/**
* | output |
* | --- |
* | "Slate shows which epics, stories and pages a design covers. It only reads and never changes anything there." |
*
* @param {Connect_IntroInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_intro = /** @type {((inputs?: Connect_IntroInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_IntroInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_intro(inputs)
	return __en.connect_intro(inputs)
});
/**
* | output |
* | --- |
* | "Continue" |
*
* @param {Connect_NextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_next = /** @type {((inputs?: Connect_NextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_NextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_next(inputs)
	return __en.connect_next(inputs)
});
/**
* | output |
* | --- |
* | "What to track is chosen per project. Save this design in a project, then choose it in the Requirements tab." |
*
* @param {Connect_No_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_no_project = /** @type {((inputs?: Connect_No_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_No_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_no_project(inputs)
	return __en.connect_no_project(inputs)
});
/**
* | output |
* | --- |
* | "There is no Atlassian Cloud site at this address. It ends in .atlassian.net." |
*
* @param {Connect_No_SiteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_no_site = /** @type {((inputs?: Connect_No_SiteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_No_SiteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_no_site(inputs)
	return __en.connect_no_site(inputs)
});
/**
* | output |
* | --- |
* | "no access" |
*
* @param {Connect_Product_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_product_none = /** @type {((inputs?: Connect_Product_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Product_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_product_none(inputs)
	return __en.connect_product_none(inputs)
});
/**
* | output |
* | --- |
* | "This account or token may not read {name}" |
*
* @param {Connect_Product_OffInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_product_off = /** @type {((inputs: Connect_Product_OffInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Product_OffInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_product_off(inputs)
	return __en.connect_product_off(inputs)
});
/**
* | output |
* | --- |
* | "{name} can be read" |
*
* @param {Connect_Product_OnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_product_on = /** @type {((inputs: Connect_Product_OnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Product_OnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_product_on(inputs)
	return __en.connect_product_on(inputs)
});
/**
* | output |
* | --- |
* | "Atlassian does not accept this email and token. Check the spelling of the email, and that you copied the whole token." |
*
* @param {Connect_RefusedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_refused = /** @type {((inputs?: Connect_RefusedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_RefusedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_refused(inputs)
	return __en.connect_refused(inputs)
});
/**
* | output |
* | --- |
* | "The token stays on this computer, outside of your projects, and is only sent to Atlassian." |
*
* @param {Connect_SafeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_safe = /** @type {((inputs?: Connect_SafeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_SafeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_safe(inputs)
	return __en.connect_safe(inputs)
});
/**
* | output |
* | --- |
* | "Connect" |
*
* @param {Connect_Sign_InInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_sign_in = /** @type {((inputs?: Connect_Sign_InInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Sign_InInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_sign_in(inputs)
	return __en.connect_sign_in(inputs)
});
/**
* | output |
* | --- |
* | "Your Atlassian site" |
*
* @param {Connect_SiteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_site = /** @type {((inputs?: Connect_SiteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_SiteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_site(inputs)
	return __en.connect_site(inputs)
});
/**
* | output |
* | --- |
* | "Paste any link from your Jira or Confluence." |
*
* @param {Connect_Site_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_site_hint = /** @type {((inputs?: Connect_Site_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Site_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_site_hint(inputs)
	return __en.connect_site_hint(inputs)
});
/**
* | output |
* | --- |
* | "your-company.atlassian.net" |
*
* @param {Connect_Site_PlaceholderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_site_placeholder = /** @type {((inputs?: Connect_Site_PlaceholderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Site_PlaceholderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_site_placeholder(inputs)
	return __en.connect_site_placeholder(inputs)
});
/**
* | output |
* | --- |
* | "What is {project} about? Add epics, a whole project or requirement pages." |
*
* @param {Connect_Sources_IntroInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_sources_intro = /** @type {((inputs: Connect_Sources_IntroInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Sources_IntroInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_sources_intro(inputs)
	return __en.connect_sources_intro(inputs)
});
/**
* | output |
* | --- |
* | "Sign in" |
*
* @param {Connect_Step_AccountInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_step_account = /** @type {((inputs?: Connect_Step_AccountInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Step_AccountInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_step_account(inputs)
	return __en.connect_step_account(inputs)
});
/**
* | output |
* | --- |
* | "Site" |
*
* @param {Connect_Step_SiteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_step_site = /** @type {((inputs?: Connect_Step_SiteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Step_SiteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_step_site(inputs)
	return __en.connect_step_site(inputs)
});
/**
* | output |
* | --- |
* | "What to track" |
*
* @param {Connect_Step_SourcesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_step_sources = /** @type {((inputs?: Connect_Step_SourcesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Step_SourcesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_step_sources(inputs)
	return __en.connect_step_sources(inputs)
});
/**
* | output |
* | --- |
* | "Connect Jira and Confluence" |
*
* @param {Connect_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_title = /** @type {((inputs?: Connect_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_title(inputs)
	return __en.connect_title(inputs)
});
/**
* | output |
* | --- |
* | "API token" |
*
* @param {Connect_TokenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_token = /** @type {((inputs?: Connect_TokenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_TokenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_token(inputs)
	return __en.connect_token(inputs)
});
/**
* | output |
* | --- |
* | "Open Atlassian" |
*
* @param {Connect_Token_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const connect_token_open = /** @type {((inputs?: Connect_Token_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Connect_Token_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.connect_token_open(inputs)
	return __en.connect_token_open(inputs)
});
/**
* | output |
* | --- |
* | "Copy" |
*
* @param {CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const copy = /** @type {((inputs?: CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.copy(inputs)
	return __en.copy(inputs)
});
/**
* | output |
* | --- |
* | "Copy CSS" |
*
* @param {Copy_CssInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const copy_css = /** @type {((inputs?: Copy_CssInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Copy_CssInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.copy_css(inputs)
	return __en.copy_css(inputs)
});
/**
* | output |
* | --- |
* | "Custom" |
*
* @param {CustomInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const custom = /** @type {((inputs?: CustomInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<CustomInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.custom(inputs)
	return __en.custom(inputs)
});
/**
* | output |
* | --- |
* | "Dark" |
*
* @param {DarkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const dark = /** @type {((inputs?: DarkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<DarkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.dark(inputs)
	return __en.dark(inputs)
});
/**
* | output |
* | --- |
* | "Data schema" |
*
* @param {Data_SchemaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const data_schema = /** @type {((inputs?: Data_SchemaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Data_SchemaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.data_schema(inputs)
	return __en.data_schema(inputs)
});
/**
* | output |
* | --- |
* | "Design canvas" |
*
* @param {Design_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const design_canvas = /** @type {((inputs?: Design_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Design_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.design_canvas(inputs)
	return __en.design_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Add a device" |
*
* @param {Device_AddInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_add = /** @type {((inputs?: Device_AddInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_AddInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_add(inputs)
	return __en.device_add(inputs)
});
/**
* | output |
* | --- |
* | "Add a device…" |
*
* @param {Device_Add_OptionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_add_option = /** @type {((inputs?: Device_Add_OptionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_Add_OptionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_add_option(inputs)
	return __en.device_add_option(inputs)
});
/**
* | output |
* | --- |
* | "Height of {label}" |
*
* @param {Device_HeightInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_height = /** @type {((inputs: Device_HeightInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_HeightInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_height(inputs)
	return __en.device_height(inputs)
});
/**
* | output |
* | --- |
* | "Name of the device" |
*
* @param {Device_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_name = /** @type {((inputs?: Device_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_name(inputs)
	return __en.device_name(inputs)
});
/**
* | output |
* | --- |
* | "Another size" |
*
* @param {Device_Other_SizeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_other_size = /** @type {((inputs?: Device_Other_SizeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_Other_SizeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_other_size(inputs)
	return __en.device_other_size(inputs)
});
/**
* | output |
* | --- |
* | "My device" |
*
* @param {Device_Own_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_own_name = /** @type {((inputs?: Device_Own_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_Own_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_own_name(inputs)
	return __en.device_own_name(inputs)
});
/**
* | output |
* | --- |
* | "Remove {label}" |
*
* @param {Device_RemoveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_remove = /** @type {((inputs: Device_RemoveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_RemoveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_remove(inputs)
	return __en.device_remove(inputs)
});
/**
* | output |
* | --- |
* | "Back to the usual ones" |
*
* @param {Device_ResetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_reset = /** @type {((inputs?: Device_ResetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_ResetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_reset(inputs)
	return __en.device_reset(inputs)
});
/**
* | output |
* | --- |
* | "Turn {label}" |
*
* @param {Device_TurnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_turn = /** @type {((inputs: Device_TurnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_TurnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_turn(inputs)
	return __en.device_turn(inputs)
});
/**
* | output |
* | --- |
* | "Swap width and height" |
*
* @param {Device_Turn_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_turn_title = /** @type {((inputs?: Device_Turn_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_Turn_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_turn_title(inputs)
	return __en.device_turn_title(inputs)
});
/**
* | output |
* | --- |
* | "Width of {label}" |
*
* @param {Device_WidthInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const device_width = /** @type {((inputs: Device_WidthInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Device_WidthInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.device_width(inputs)
	return __en.device_width(inputs)
});
/**
* | output |
* | --- |
* | "Cancel" |
*
* @param {Dialog_CancelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const dialog_cancel = /** @type {((inputs?: Dialog_CancelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Dialog_CancelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.dialog_cancel(inputs)
	return __en.dialog_cancel(inputs)
});
/**
* | output |
* | --- |
* | "Distribute horizontally" |
*
* @param {Distribute_XInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const distribute_x = /** @type {((inputs?: Distribute_XInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Distribute_XInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.distribute_x(inputs)
	return __en.distribute_x(inputs)
});
/**
* | output |
* | --- |
* | "Distribute vertically" |
*
* @param {Distribute_YInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const distribute_y = /** @type {((inputs?: Distribute_YInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Distribute_YInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.distribute_y(inputs)
	return __en.distribute_y(inputs)
});
/**
* | output |
* | --- |
* | "All" |
*
* @param {Doc_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_all = /** @type {((inputs?: Doc_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_all(inputs)
	return __en.doc_all(inputs)
});
/**
* | output |
* | --- |
* | "Close" |
*
* @param {Doc_CloseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_close = /** @type {((inputs?: Doc_CloseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_CloseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_close(inputs)
	return __en.doc_close(inputs)
});
/**
* | output |
* | --- |
* | "Colors" |
*
* @param {Doc_ColorsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_colors = /** @type {((inputs?: Doc_ColorsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_ColorsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_colors(inputs)
	return __en.doc_colors(inputs)
});
/**
* | output |
* | --- |
* | "Comments" |
*
* @param {Doc_CommentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_comments = /** @type {((inputs?: Doc_CommentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_CommentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_comments(inputs)
	return __en.doc_comments(inputs)
});
/**
* | output |
* | --- |
* | "All" |
*
* @param {Doc_Comments_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_comments_all = /** @type {((inputs?: Doc_Comments_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Comments_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_comments_all(inputs)
	return __en.doc_comments_all(inputs)
});
/**
* | output |
* | --- |
* | "None" |
*
* @param {Doc_Comments_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_comments_none = /** @type {((inputs?: Doc_Comments_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Comments_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_comments_none(inputs)
	return __en.doc_comments_none(inputs)
});
/**
* | output |
* | --- |
* | "Open ones" |
*
* @param {Doc_Comments_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_comments_open = /** @type {((inputs?: Doc_Comments_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Comments_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_comments_open(inputs)
	return __en.doc_comments_open(inputs)
});
/**
* | output |
* | --- |
* | "Download PDF" |
*
* @param {Doc_DownloadInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_download = /** @type {((inputs?: Doc_DownloadInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_DownloadInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_download(inputs)
	return __en.doc_download(inputs)
});
/**
* | output |
* | --- |
* | "Export document" |
*
* @param {Doc_Export_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_export_title = /** @type {((inputs?: Doc_Export_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Export_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_export_title(inputs)
	return __en.doc_export_title(inputs)
});
/**
* | output |
* | --- |
* | "Exported {name}" |
*
* @param {Doc_ExportedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_exported = /** @type {((inputs: Doc_ExportedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_ExportedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_exported(inputs)
	return __en.doc_exported(inputs)
});
/**
* | output |
* | --- |
* | "Export the design as a PDF document" |
*
* @param {Doc_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_label = /** @type {((inputs?: Doc_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_label(inputs)
	return __en.doc_label(inputs)
});
/**
* | output |
* | --- |
* | "Looking for LaTeX…" |
*
* @param {Doc_LookingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_looking = /** @type {((inputs?: Doc_LookingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_LookingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_looking(inputs)
	return __en.doc_looking(inputs)
});
/**
* | output |
* | --- |
* | "Navigation and state changes" |
*
* @param {Doc_NavigationInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_navigation = /** @type {((inputs?: Doc_NavigationInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_NavigationInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_navigation(inputs)
	return __en.doc_navigation(inputs)
});
/**
* | output |
* | --- |
* | "There are no screens to export yet." |
*
* @param {Doc_No_ScreensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_no_screens = /** @type {((inputs?: Doc_No_ScreensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_No_ScreensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_no_screens(inputs)
	return __en.doc_no_screens(inputs)
});
/**
* | output |
* | --- |
* | "Preset" |
*
* @param {Doc_PresetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset = /** @type {((inputs?: Doc_PresetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_PresetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset(inputs)
	return __en.doc_preset(inputs)
});
/**
* | output |
* | --- |
* | "Everything" |
*
* @param {Doc_Preset_EverythingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_everything = /** @type {((inputs?: Doc_Preset_EverythingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_EverythingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_everything(inputs)
	return __en.doc_preset_everything(inputs)
});
/**
* | output |
* | --- |
* | "Every section and all comments." |
*
* @param {Doc_Preset_Everything_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_everything_hint = /** @type {((inputs?: Doc_Preset_Everything_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_Everything_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_everything_hint(inputs)
	return __en.doc_preset_everything_hint(inputs)
});
/**
* | output |
* | --- |
* | "Handoff" |
*
* @param {Doc_Preset_HandoffInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_handoff = /** @type {((inputs?: Doc_Preset_HandoffInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_HandoffInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_handoff(inputs)
	return __en.doc_preset_handoff(inputs)
});
/**
* | output |
* | --- |
* | "Stories, flow and color tokens for developers." |
*
* @param {Doc_Preset_Handoff_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_handoff_hint = /** @type {((inputs?: Doc_Preset_Handoff_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_Handoff_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_handoff_hint(inputs)
	return __en.doc_preset_handoff_hint(inputs)
});
/**
* | output |
* | --- |
* | "Presentation" |
*
* @param {Doc_Preset_PresentationInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_presentation = /** @type {((inputs?: Doc_Preset_PresentationInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_PresentationInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_presentation(inputs)
	return __en.doc_preset_presentation(inputs)
});
/**
* | output |
* | --- |
* | "Only the screens, without notes or metadata." |
*
* @param {Doc_Preset_Presentation_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_presentation_hint = /** @type {((inputs?: Doc_Preset_Presentation_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_Presentation_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_presentation_hint(inputs)
	return __en.doc_preset_presentation_hint(inputs)
});
/**
* | output |
* | --- |
* | "Review" |
*
* @param {Doc_Preset_ReviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_review = /** @type {((inputs?: Doc_Preset_ReviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_ReviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_review(inputs)
	return __en.doc_preset_review(inputs)
});
/**
* | output |
* | --- |
* | "Screens, open tasks and all comments for a design review." |
*
* @param {Doc_Preset_Review_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preset_review_hint = /** @type {((inputs?: Doc_Preset_Review_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preset_Review_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preset_review_hint(inputs)
	return __en.doc_preset_review_hint(inputs)
});
/**
* | output |
* | --- |
* | "Preview of the document" |
*
* @param {Doc_Preview_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_preview_title = /** @type {((inputs?: Doc_Preview_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_Preview_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_preview_title(inputs)
	return __en.doc_preview_title(inputs)
});
/**
* | output |
* | --- |
* | "Screens" |
*
* @param {Doc_ScreensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_screens = /** @type {((inputs?: Doc_ScreensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_ScreensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_screens(inputs)
	return __en.doc_screens(inputs)
});
/**
* | output |
* | --- |
* | "Selected ({count})" |
*
* @param {Doc_SelectedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_selected = /** @type {((inputs: Doc_SelectedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_SelectedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_selected(inputs)
	return __en.doc_selected(inputs)
});
/**
* | output |
* | --- |
* | "Tasks" |
*
* @param {Doc_TasksInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_tasks = /** @type {((inputs?: Doc_TasksInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_TasksInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_tasks(inputs)
	return __en.doc_tasks(inputs)
});
/**
* | output |
* | --- |
* | "Typesetting…" |
*
* @param {Doc_TypesettingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_typesetting = /** @type {((inputs?: Doc_TypesettingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_TypesettingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_typesetting(inputs)
	return __en.doc_typesetting(inputs)
});
/**
* | output |
* | --- |
* | "User stories" |
*
* @param {Doc_User_StoriesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const doc_user_stories = /** @type {((inputs?: Doc_User_StoriesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Doc_User_StoriesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.doc_user_stories(inputs)
	return __en.doc_user_stories(inputs)
});
/**
* | output |
* | --- |
* | "Docs" |
*
* @param {DocsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const docs = /** @type {((inputs?: DocsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<DocsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.docs(inputs)
	return __en.docs(inputs)
});
/**
* | output |
* | --- |
* | "Documentation" |
*
* @param {DocumentationInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const documentation = /** @type {((inputs?: DocumentationInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<DocumentationInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.documentation(inputs)
	return __en.documentation(inputs)
});
/**
* | output |
* | --- |
* | "Documentation pages" |
*
* @param {Documentation_PagesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const documentation_pages = /** @type {((inputs?: Documentation_PagesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Documentation_PagesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.documentation_pages(inputs)
	return __en.documentation_pages(inputs)
});
/**
* | output |
* | --- |
* | "Download bundle" |
*
* @param {Download_BundleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const download_bundle = /** @type {((inputs?: Download_BundleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Download_BundleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.download_bundle(inputs)
	return __en.download_bundle(inputs)
});
/**
* | output |
* | --- |
* | "Download .rs" |
*
* @param {Download_RsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const download_rs = /** @type {((inputs?: Download_RsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Download_RsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.download_rs(inputs)
	return __en.download_rs(inputs)
});
/**
* | output |
* | --- |
* | "Download .ui.json" |
*
* @param {Download_Ui_JsonInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const download_ui_json = /** @type {((inputs?: Download_Ui_JsonInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Download_Ui_JsonInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.download_ui_json(inputs)
	return __en.download_ui_json(inputs)
});
/**
* | output |
* | --- |
* | "Slate design editor" |
*
* @param {Editor_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const editor_title = /** @type {((inputs?: Editor_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Editor_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.editor_title(inputs)
	return __en.editor_title(inputs)
});
/**
* | output |
* | --- |
* | "Editor views" |
*
* @param {Editor_ViewsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const editor_views = /** @type {((inputs?: Editor_ViewsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Editor_ViewsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.editor_views(inputs)
	return __en.editor_views(inputs)
});
/**
* | output |
* | --- |
* | "egui code" |
*
* @param {Egui_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const egui_code = /** @type {((inputs?: Egui_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Egui_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.egui_code(inputs)
	return __en.egui_code(inputs)
});
/**
* | output |
* | --- |
* | "Export from canvas" |
*
* @param {Export_From_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const export_from_canvas = /** @type {((inputs?: Export_From_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Export_From_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.export_from_canvas(inputs)
	return __en.export_from_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Color" |
*
* @param {Field_ColorInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_color = /** @type {((inputs?: Field_ColorInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_ColorInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_color(inputs)
	return __en.field_color(inputs)
});
/**
* | output |
* | --- |
* | "Color value or token" |
*
* @param {Field_Color_ValueInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_color_value = /** @type {((inputs?: Field_Color_ValueInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_Color_ValueInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_color_value(inputs)
	return __en.field_color_value(inputs)
});
/**
* | output |
* | --- |
* | "Contrast: {white}:1 on white · {black}:1 on black" |
*
* @param {Field_ContrastInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_contrast = /** @type {((inputs: Field_ContrastInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_ContrastInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_contrast(inputs)
	return __en.field_contrast(inputs)
});
/**
* | output |
* | --- |
* | "Contrast: choose a hex color to compare" |
*
* @param {Field_Contrast_ChooseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_contrast_choose = /** @type {((inputs?: Field_Contrast_ChooseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_Contrast_ChooseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_contrast_choose(inputs)
	return __en.field_contrast_choose(inputs)
});
/**
* | output |
* | --- |
* | "Contrast: {white}:1 on white · {black}:1 on black" |
*
* @param {Field_Contrast_PrefixInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_contrast_prefix = /** @type {((inputs: Field_Contrast_PrefixInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_Contrast_PrefixInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_contrast_prefix(inputs)
	return __en.field_contrast_prefix(inputs)
});
/**
* | output |
* | --- |
* | "Recent" |
*
* @param {Field_RecentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_recent = /** @type {((inputs?: Field_RecentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_RecentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_recent(inputs)
	return __en.field_recent(inputs)
});
/**
* | output |
* | --- |
* | "Show colors and tokens" |
*
* @param {Field_Show_ColorsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_show_colors = /** @type {((inputs?: Field_Show_ColorsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_Show_ColorsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_show_colors(inputs)
	return __en.field_show_colors(inputs)
});
/**
* | output |
* | --- |
* | "Tokens" |
*
* @param {Field_TokensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_tokens = /** @type {((inputs?: Field_TokensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_TokensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_tokens(inputs)
	return __en.field_tokens(inputs)
});
/**
* | output |
* | --- |
* | "In this design" |
*
* @param {Field_UsedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const field_used = /** @type {((inputs?: Field_UsedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Field_UsedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.field_used(inputs)
	return __en.field_used(inputs)
});
/**
* | output |
* | --- |
* | "File name" |
*
* @param {File_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const file_name = /** @type {((inputs?: File_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<File_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.file_name(inputs)
	return __en.file_name(inputs)
});
/**
* | output |
* | --- |
* | "Filter layers" |
*
* @param {Filter_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const filter_layers = /** @type {((inputs?: Filter_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Filter_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.filter_layers(inputs)
	return __en.filter_layers(inputs)
});
/**
* | output |
* | --- |
* | "Find and replace" |
*
* @param {Find_ReplaceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const find_replace = /** @type {((inputs?: Find_ReplaceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Find_ReplaceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.find_replace(inputs)
	return __en.find_replace(inputs)
});
/**
* | output |
* | --- |
* | "Generate from canvas" |
*
* @param {Generate_From_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const generate_from_canvas = /** @type {((inputs?: Generate_From_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Generate_From_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.generate_from_canvas(inputs)
	return __en.generate_from_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Got it" |
*
* @param {Got_ItInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const got_it = /** @type {((inputs?: Got_ItInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Got_ItInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.got_it(inputs)
	return __en.got_it(inputs)
});
/**
* | output |
* | --- |
* | "Views of this group" |
*
* @param {Group_ViewsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const group_views = /** @type {((inputs?: Group_ViewsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Group_ViewsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.group_views(inputs)
	return __en.group_views(inputs)
});
/**
* | output |
* | --- |
* | "Findings jump to their layer, and contrast, small text, cut-off text and tiny tap targets get a Fix button. The audit runs again on every change." |
*
* @param {Hint_Checks_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_checks_copy = /** @type {((inputs?: Hint_Checks_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Checks_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_checks_copy(inputs)
	return __en.hint_checks_copy(inputs)
});
/**
* | output |
* | --- |
* | "Checks" |
*
* @param {Hint_Checks_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_checks_label = /** @type {((inputs?: Hint_Checks_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Checks_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_checks_label(inputs)
	return __en.hint_checks_label(inputs)
});
/**
* | output |
* | --- |
* | "Fix common issues in one click" |
*
* @param {Hint_Checks_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_checks_title = /** @type {((inputs?: Hint_Checks_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Checks_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_checks_title(inputs)
	return __en.hint_checks_title(inputs)
});
/**
* | output |
* | --- |
* | "Search MUI or all Iconify sets, switch between filled, outlined and rounded, then click an icon to place it on the canvas." |
*
* @param {Hint_Icons_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_icons_copy = /** @type {((inputs?: Hint_Icons_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Icons_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_icons_copy(inputs)
	return __en.hint_icons_copy(inputs)
});
/**
* | output |
* | --- |
* | "Icons" |
*
* @param {Hint_Icons_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_icons_label = /** @type {((inputs?: Hint_Icons_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Icons_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_icons_label(inputs)
	return __en.hint_icons_label(inputs)
});
/**
* | output |
* | --- |
* | "Find an icon in any set" |
*
* @param {Hint_Icons_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_icons_title = /** @type {((inputs?: Hint_Icons_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Icons_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_icons_title(inputs)
	return __en.hint_icons_title(inputs)
});
/**
* | output |
* | --- |
* | "Open the address of a local web app, click any element to change its styles, or capture the page as editable layers with the Capture menu." |
*
* @param {Hint_Live_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_live_copy = /** @type {((inputs?: Hint_Live_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Live_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_live_copy(inputs)
	return __en.hint_live_copy(inputs)
});
/**
* | output |
* | --- |
* | "Live" |
*
* @param {Hint_Live_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_live_label = /** @type {((inputs?: Hint_Live_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Live_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_live_label(inputs)
	return __en.hint_live_label(inputs)
});
/**
* | output |
* | --- |
* | "Edit a running page in place" |
*
* @param {Hint_Live_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_live_title = /** @type {((inputs?: Hint_Live_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Live_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_live_title(inputs)
	return __en.hint_live_title(inputs)
});
/**
* | output |
* | --- |
* | "Switch screen, state, viewport, language and dark mode here. Click links in the design to move through the app just as people will." |
*
* @param {Hint_Preview_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_preview_copy = /** @type {((inputs?: Hint_Preview_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Preview_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_preview_copy(inputs)
	return __en.hint_preview_copy(inputs)
});
/**
* | output |
* | --- |
* | "Preview" |
*
* @param {Hint_Preview_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_preview_label = /** @type {((inputs?: Hint_Preview_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Preview_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_preview_label(inputs)
	return __en.hint_preview_label(inputs)
});
/**
* | output |
* | --- |
* | "Try the design like a user" |
*
* @param {Hint_Preview_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_preview_title = /** @type {((inputs?: Hint_Preview_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Preview_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_preview_title(inputs)
	return __en.hint_preview_title(inputs)
});
/**
* | output |
* | --- |
* | "Every root frame is a screen. Click a card to jump to it, hover to see its links, and select a layer and press L to connect it to another screen." |
*
* @param {Hint_Screens_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_screens_copy = /** @type {((inputs?: Hint_Screens_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Screens_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_screens_copy(inputs)
	return __en.hint_screens_copy(inputs)
});
/**
* | output |
* | --- |
* | "Every root frame is a screen. Tap a card to jump to it. To connect a layer to another screen, select it and pick the screen in the edit panel." |
*
* @param {Hint_Screens_Copy_TouchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_screens_copy_touch = /** @type {((inputs?: Hint_Screens_Copy_TouchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Screens_Copy_TouchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_screens_copy_touch(inputs)
	return __en.hint_screens_copy_touch(inputs)
});
/**
* | output |
* | --- |
* | "Screens" |
*
* @param {Hint_Screens_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_screens_label = /** @type {((inputs?: Hint_Screens_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Screens_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_screens_label(inputs)
	return __en.hint_screens_label(inputs)
});
/**
* | output |
* | --- |
* | "Map your screens and links" |
*
* @param {Hint_Screens_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const hint_screens_title = /** @type {((inputs?: Hint_Screens_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Hint_Screens_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.hint_screens_title(inputs)
	return __en.hint_screens_title(inputs)
});
/**
* | output |
* | --- |
* | "Recovery snapshots cleared" |
*
* @param {History_ClearedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_cleared = /** @type {((inputs?: History_ClearedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_ClearedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_cleared(inputs)
	return __en.history_cleared(inputs)
});
/**
* | output |
* | --- |
* | "Jump to after \"{label}\"" |
*
* @param {History_Jump_AfterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_jump_after = /** @type {((inputs: History_Jump_AfterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Jump_AfterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_jump_after(inputs)
	return __en.history_jump_after(inputs)
});
/**
* | output |
* | --- |
* | "Jump to the start" |
*
* @param {History_Jump_StartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_jump_start = /** @type {((inputs?: History_Jump_StartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Jump_StartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_jump_start(inputs)
	return __en.history_jump_start(inputs)
});
/**
* | output |
* | --- |
* | "Nothing to undo yet" |
*
* @param {History_Nothing_UndoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_nothing_undo = /** @type {((inputs?: History_Nothing_UndoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Nothing_UndoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_nothing_undo(inputs)
	return __en.history_nothing_undo(inputs)
});
/**
* | output |
* | --- |
* | "Redo: {label}" |
*
* @param {History_Redo_PrefixInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_redo_prefix = /** @type {((inputs: History_Redo_PrefixInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Redo_PrefixInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_redo_prefix(inputs)
	return __en.history_redo_prefix(inputs)
});
/**
* | output |
* | --- |
* | "Redo to after \"{label}\"" |
*
* @param {History_Redo_ToInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_redo_to = /** @type {((inputs: History_Redo_ToInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Redo_ToInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_redo_to(inputs)
	return __en.history_redo_to(inputs)
});
/**
* | output |
* | --- |
* | "Restore" |
*
* @param {History_RestoreInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_restore = /** @type {((inputs?: History_RestoreInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_RestoreInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_restore(inputs)
	return __en.history_restore(inputs)
});
/**
* | output |
* | --- |
* | "That recovery snapshot could not be opened" |
*
* @param {History_Restore_FailedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_restore_failed = /** @type {((inputs?: History_Restore_FailedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Restore_FailedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_restore_failed(inputs)
	return __en.history_restore_failed(inputs)
});
/**
* | output |
* | --- |
* | "Restored snapshot from {time}" |
*
* @param {History_RestoredInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_restored = /** @type {((inputs: History_RestoredInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_RestoredInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_restored(inputs)
	return __en.history_restored(inputs)
});
/**
* | output |
* | --- |
* | "Restored · {label}" |
*
* @param {History_Restored_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_restored_label = /** @type {((inputs: History_Restored_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Restored_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_restored_label(inputs)
	return __en.history_restored_label(inputs)
});
/**
* | output |
* | --- |
* | "Snapshots appear while you edit." |
*
* @param {History_Snapshots_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_snapshots_empty = /** @type {((inputs?: History_Snapshots_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Snapshots_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_snapshots_empty(inputs)
	return __en.history_snapshots_empty(inputs)
});
/**
* | output |
* | --- |
* | "Undo: {label}" |
*
* @param {History_Undo_PrefixInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_undo_prefix = /** @type {((inputs: History_Undo_PrefixInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Undo_PrefixInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_undo_prefix(inputs)
	return __en.history_undo_prefix(inputs)
});
/**
* | output |
* | --- |
* | "Undo to after \"{label}\"" |
*
* @param {History_Undo_ToInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const history_undo_to = /** @type {((inputs: History_Undo_ToInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<History_Undo_ToInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.history_undo_to(inputs)
	return __en.history_undo_to(inputs)
});
/**
* | output |
* | --- |
* | "Import into canvas" |
*
* @param {Import_Into_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const import_into_canvas = /** @type {((inputs?: Import_Into_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Import_Into_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.import_into_canvas(inputs)
	return __en.import_into_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Inspector" |
*
* @param {InspectorInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector = /** @type {((inputs?: InspectorInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<InspectorInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector(inputs)
	return __en.inspector(inputs)
});
/**
* | output |
* | --- |
* | "Appearance" |
*
* @param {Inspector_AppearanceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_appearance = /** @type {((inputs?: Inspector_AppearanceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_AppearanceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_appearance(inputs)
	return __en.inspector_appearance(inputs)
});
/**
* | output |
* | --- |
* | "Center horizontally" |
*
* @param {Inspector_Center_HInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_center_h = /** @type {((inputs?: Inspector_Center_HInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Center_HInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_center_h(inputs)
	return __en.inspector_center_h(inputs)
});
/**
* | output |
* | --- |
* | "Center horizontally in the parent frame" |
*
* @param {Inspector_Center_H_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_center_h_title = /** @type {((inputs?: Inspector_Center_H_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Center_H_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_center_h_title(inputs)
	return __en.inspector_center_h_title(inputs)
});
/**
* | output |
* | --- |
* | "Center vertically" |
*
* @param {Inspector_Center_VInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_center_v = /** @type {((inputs?: Inspector_Center_VInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Center_VInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_center_v(inputs)
	return __en.inspector_center_v(inputs)
});
/**
* | output |
* | --- |
* | "Center vertically in the parent frame" |
*
* @param {Inspector_Center_V_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_center_v_title = /** @type {((inputs?: Inspector_Center_V_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Center_V_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_center_v_title(inputs)
	return __en.inspector_center_v_title(inputs)
});
/**
* | output |
* | --- |
* | "Create component" |
*
* @param {Inspector_Create_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_create_component = /** @type {((inputs?: Inspector_Create_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Create_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_create_component(inputs)
	return __en.inspector_create_component(inputs)
});
/**
* | output |
* | --- |
* | "Delete" |
*
* @param {Inspector_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_delete = /** @type {((inputs?: Inspector_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_delete(inputs)
	return __en.inspector_delete(inputs)
});
/**
* | output |
* | --- |
* | "Duplicate" |
*
* @param {Inspector_DuplicateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_duplicate = /** @type {((inputs?: Inspector_DuplicateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_DuplicateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_duplicate(inputs)
	return __en.inspector_duplicate(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer on the canvas to edit its layout, type and style." |
*
* @param {Inspector_Empty_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_empty_hint = /** @type {((inputs?: Inspector_Empty_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Empty_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_empty_hint(inputs)
	return __en.inspector_empty_hint(inputs)
});
/**
* | output |
* | --- |
* | "Group" |
*
* @param {Inspector_GroupInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_group = /** @type {((inputs?: Inspector_GroupInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_GroupInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_group(inputs)
	return __en.inspector_group(inputs)
});
/**
* | output |
* | --- |
* | "Group: wrap the layers in a frame (Ctrl/Cmd+G)" |
*
* @param {Inspector_Group_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_group_title = /** @type {((inputs?: Inspector_Group_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Group_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_group_title(inputs)
	return __en.inspector_group_title(inputs)
});
/**
* | output |
* | --- |
* | "Layer name" |
*
* @param {Inspector_Layer_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_layer_name = /** @type {((inputs?: Inspector_Layer_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Layer_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_layer_name(inputs)
	return __en.inspector_layer_name(inputs)
});
/**
* | output |
* | --- |
* | "{count} layers" |
*
* @param {Inspector_Layers_CountInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_layers_count = /** @type {((inputs: Inspector_Layers_CountInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Layers_CountInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_layers_count(inputs)
	return __en.inspector_layers_count(inputs)
});
/**
* | output |
* | --- |
* | "Position and size" |
*
* @param {Inspector_Position_SizeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_position_size = /** @type {((inputs?: Inspector_Position_SizeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_Position_SizeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_position_size(inputs)
	return __en.inspector_position_size(inputs)
});
/**
* | output |
* | --- |
* | "Requirements" |
*
* @param {Inspector_RequirementsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const inspector_requirements = /** @type {((inputs?: Inspector_RequirementsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inspector_RequirementsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.inspector_requirements(inputs)
	return __en.inspector_requirements(inputs)
});
/**
* | output |
* | --- |
* | "Opened an example project for the introduction" |
*
* @param {Intro_Example_OpenedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const intro_example_opened = /** @type {((inputs?: Intro_Example_OpenedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Intro_Example_OpenedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.intro_example_opened(inputs)
	return __en.intro_example_opened(inputs)
});
/**
* | output |
* | --- |
* | "Language" |
*
* @param {LanguageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language = /** @type {((inputs?: LanguageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<LanguageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language(inputs)
	return __en.language(inputs)
});
/**
* | output |
* | --- |
* | "German" |
*
* @param {Language_DeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language_de = /** @type {((inputs?: Language_DeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Language_DeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language_de(inputs)
	return __en.language_de(inputs)
});
/**
* | output |
* | --- |
* | "English" |
*
* @param {Language_EnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language_en = /** @type {((inputs?: Language_EnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Language_EnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language_en(inputs)
	return __en.language_en(inputs)
});
/**
* | output |
* | --- |
* | "French" |
*
* @param {Language_FrInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language_fr = /** @type {((inputs?: Language_FrInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Language_FrInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language_fr(inputs)
	return __en.language_fr(inputs)
});
/**
* | output |
* | --- |
* | "Dutch" |
*
* @param {Language_NlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language_nl = /** @type {((inputs?: Language_NlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Language_NlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language_nl(inputs)
	return __en.language_nl(inputs)
});
/**
* | output |
* | --- |
* | "Interface language" |
*
* @param {Language_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const language_title = /** @type {((inputs?: Language_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Language_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.language_title(inputs)
	return __en.language_title(inputs)
});
/**
* | output |
* | --- |
* | "Large design · {layers} layers" |
*
* @param {Large_DesignInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design = /** @type {((inputs: Large_DesignInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_DesignInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design(inputs)
	return __en.large_design(inputs)
});
/**
* | output |
* | --- |
* | "Dismiss" |
*
* @param {Large_Design_DismissInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design_dismiss = /** @type {((inputs?: Large_Design_DismissInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_Design_DismissInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design_dismiss(inputs)
	return __en.large_design_dismiss(inputs)
});
/**
* | output |
* | --- |
* | "Do not show this notice for {name} again" |
*
* @param {Large_Design_Dismiss_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design_dismiss_title = /** @type {((inputs: Large_Design_Dismiss_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_Design_Dismiss_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design_dismiss_title(inputs)
	return __en.large_design_dismiss_title(inputs)
});
/**
* | output |
* | --- |
* | "Filter layers" |
*
* @param {Large_Design_FilterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design_filter = /** @type {((inputs?: Large_Design_FilterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_Design_FilterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design_filter(inputs)
	return __en.large_design_filter(inputs)
});
/**
* | output |
* | --- |
* | "Hide panels" |
*
* @param {Large_Design_Hide_PanelsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design_hide_panels = /** @type {((inputs?: Large_Design_Hide_PanelsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_Design_Hide_PanelsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design_hide_panels(inputs)
	return __en.large_design_hide_panels(inputs)
});
/**
* | output |
* | --- |
* | "Hiding the panels (\\) or filtering Layers keeps the canvas light. Autosave waits until a drag ends." |
*
* @param {Large_Design_NoteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const large_design_note = /** @type {((inputs?: Large_Design_NoteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Large_Design_NoteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.large_design_note(inputs)
	return __en.large_design_note(inputs)
});
/**
* | output |
* | --- |
* | "Layers" |
*
* @param {LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers = /** @type {((inputs?: LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers(inputs)
	return __en.layers(inputs)
});
/**
* | output |
* | --- |
* | "Collapse" |
*
* @param {Layers_CollapseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_collapse = /** @type {((inputs?: Layers_CollapseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_CollapseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_collapse(inputs)
	return __en.layers_collapse(inputs)
});
/**
* | output |
* | --- |
* | "No layers yet. Draw a frame to start." |
*
* @param {Layers_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_empty = /** @type {((inputs?: Layers_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_empty(inputs)
	return __en.layers_empty(inputs)
});
/**
* | output |
* | --- |
* | "Expand" |
*
* @param {Layers_ExpandInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_expand = /** @type {((inputs?: Layers_ExpandInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_ExpandInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_expand(inputs)
	return __en.layers_expand(inputs)
});
/**
* | output |
* | --- |
* | "Hide layer" |
*
* @param {Layers_HideInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_hide = /** @type {((inputs?: Layers_HideInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_HideInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_hide(inputs)
	return __en.layers_hide(inputs)
});
/**
* | output |
* | --- |
* | "Lock layer" |
*
* @param {Layers_LockInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_lock = /** @type {((inputs?: Layers_LockInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_LockInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_lock(inputs)
	return __en.layers_lock(inputs)
});
/**
* | output |
* | --- |
* | "No layer has this name." |
*
* @param {Layers_No_MatchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_no_match = /** @type {((inputs?: Layers_No_MatchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_No_MatchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_no_match(inputs)
	return __en.layers_no_match(inputs)
});
/**
* | output |
* | --- |
* | "Show layer" |
*
* @param {Layers_ShowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_show = /** @type {((inputs?: Layers_ShowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_ShowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_show(inputs)
	return __en.layers_show(inputs)
});
/**
* | output |
* | --- |
* | "Unlock layer" |
*
* @param {Layers_UnlockInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const layers_unlock = /** @type {((inputs?: Layers_UnlockInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Layers_UnlockInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.layers_unlock(inputs)
	return __en.layers_unlock(inputs)
});
/**
* | output |
* | --- |
* | "Leave a comment" |
*
* @param {Leave_CommentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const leave_comment = /** @type {((inputs?: Leave_CommentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Leave_CommentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.leave_comment(inputs)
	return __en.leave_comment(inputs)
});
/**
* | output |
* | --- |
* | "Light" |
*
* @param {LightInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const light = /** @type {((inputs?: LightInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<LightInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.light(inputs)
	return __en.light(inputs)
});
/**
* | output |
* | --- |
* | "Enter its address above, then click elements to change their styles or take the page into the design." |
*
* @param {Live_Empty_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_empty_text = /** @type {((inputs?: Live_Empty_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Empty_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_empty_text(inputs)
	return __en.live_empty_text(inputs)
});
/**
* | output |
* | --- |
* | "Edit a running web app" |
*
* @param {Live_Empty_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_empty_title = /** @type {((inputs?: Live_Empty_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Empty_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_empty_title(inputs)
	return __en.live_empty_title(inputs)
});
/**
* | output |
* | --- |
* | "Pick elements in the page" |
*
* @param {Live_Pick_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_pick_title = /** @type {((inputs?: Live_Pick_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Pick_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_pick_title(inputs)
	return __en.live_pick_title(inputs)
});
/**
* | output |
* | --- |
* | "Click an element in the page to edit it." |
*
* @param {Live_Selection_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_selection_hint = /** @type {((inputs?: Live_Selection_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Selection_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_selection_hint(inputs)
	return __en.live_selection_hint(inputs)
});
/**
* | output |
* | --- |
* | "Show interaction dots" |
*
* @param {Live_Show_DotsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_show_dots = /** @type {((inputs?: Live_Show_DotsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Show_DotsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_show_dots(inputs)
	return __en.live_show_dots(inputs)
});
/**
* | output |
* | --- |
* | "Live styles" |
*
* @param {Live_StylesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_styles = /** @type {((inputs?: Live_StylesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_StylesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_styles(inputs)
	return __en.live_styles(inputs)
});
/**
* | output |
* | --- |
* | "To canvas" |
*
* @param {Live_To_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_to_canvas = /** @type {((inputs?: Live_To_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_To_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_to_canvas(inputs)
	return __en.live_to_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Turns the page as it is now into an editable screen" |
*
* @param {Live_To_Canvas_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_to_canvas_title = /** @type {((inputs?: Live_To_Canvas_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_To_Canvas_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_to_canvas_title(inputs)
	return __en.live_to_canvas_title(inputs)
});
/**
* | output |
* | --- |
* | "Live web app" |
*
* @param {Live_Web_AppInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const live_web_app = /** @type {((inputs?: Live_Web_AppInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Live_Web_AppInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.live_web_app(inputs)
	return __en.live_web_app(inputs)
});
/**
* | output |
* | --- |
* | "As designed" |
*
* @param {Look_As_DesignedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const look_as_designed = /** @type {((inputs?: Look_As_DesignedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Look_As_DesignedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.look_as_designed(inputs)
	return __en.look_as_designed(inputs)
});
/**
* | output |
* | --- |
* | "Menu" |
*
* @param {MenuInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu = /** @type {((inputs?: MenuInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<MenuInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu(inputs)
	return __en.menu(inputs)
});
/**
* | output |
* | --- |
* | "Accessibility preview" |
*
* @param {Menu_Accessibility_PreviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_accessibility_preview = /** @type {((inputs?: Menu_Accessibility_PreviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Accessibility_PreviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_accessibility_preview(inputs)
	return __en.menu_accessibility_preview(inputs)
});
/**
* | output |
* | --- |
* | "Bring forward" |
*
* @param {Menu_Bring_ForwardInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_bring_forward = /** @type {((inputs?: Menu_Bring_ForwardInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Bring_ForwardInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_bring_forward(inputs)
	return __en.menu_bring_forward(inputs)
});
/**
* | output |
* | --- |
* | "Comment here" |
*
* @param {Menu_Comment_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_comment_here = /** @type {((inputs?: Menu_Comment_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Comment_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_comment_here(inputs)
	return __en.menu_comment_here(inputs)
});
/**
* | output |
* | --- |
* | "Compare with the code" |
*
* @param {Menu_Compare_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_compare_code = /** @type {((inputs?: Menu_Compare_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Compare_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_compare_code(inputs)
	return __en.menu_compare_code(inputs)
});
/**
* | output |
* | --- |
* | "Compare with the saved version" |
*
* @param {Menu_Compare_SavedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_compare_saved = /** @type {((inputs?: Menu_Compare_SavedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Compare_SavedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_compare_saved(inputs)
	return __en.menu_compare_saved(inputs)
});
/**
* | output |
* | --- |
* | "Copy" |
*
* @param {Menu_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_copy = /** @type {((inputs?: Menu_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_copy(inputs)
	return __en.menu_copy(inputs)
});
/**
* | output |
* | --- |
* | "Copy as image" |
*
* @param {Menu_Copy_ImageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_copy_image = /** @type {((inputs?: Menu_Copy_ImageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Copy_ImageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_copy_image(inputs)
	return __en.menu_copy_image(inputs)
});
/**
* | output |
* | --- |
* | "Copy review link" |
*
* @param {Menu_Copy_ReviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_copy_review = /** @type {((inputs?: Menu_Copy_ReviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Copy_ReviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_copy_review(inputs)
	return __en.menu_copy_review(inputs)
});
/**
* | output |
* | --- |
* | "Copy share link" |
*
* @param {Menu_Copy_ShareInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_copy_share = /** @type {((inputs?: Menu_Copy_ShareInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Copy_ShareInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_copy_share(inputs)
	return __en.menu_copy_share(inputs)
});
/**
* | output |
* | --- |
* | "Copy style" |
*
* @param {Menu_Copy_StyleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_copy_style = /** @type {((inputs?: Menu_Copy_StyleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Copy_StyleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_copy_style(inputs)
	return __en.menu_copy_style(inputs)
});
/**
* | output |
* | --- |
* | "Cut" |
*
* @param {Menu_CutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_cut = /** @type {((inputs?: Menu_CutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_CutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_cut(inputs)
	return __en.menu_cut(inputs)
});
/**
* | output |
* | --- |
* | "Delete" |
*
* @param {Menu_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_delete = /** @type {((inputs?: Menu_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_delete(inputs)
	return __en.menu_delete(inputs)
});
/**
* | output |
* | --- |
* | "Detach copy" |
*
* @param {Menu_Detach_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_detach_copy = /** @type {((inputs?: Menu_Detach_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Detach_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_detach_copy(inputs)
	return __en.menu_detach_copy(inputs)
});
/**
* | output |
* | --- |
* | "Dissolve component" |
*
* @param {Menu_Dissolve_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_dissolve_component = /** @type {((inputs?: Menu_Dissolve_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Dissolve_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_dissolve_component(inputs)
	return __en.menu_dissolve_component(inputs)
});
/**
* | output |
* | --- |
* | "Duplicate" |
*
* @param {Menu_DuplicateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_duplicate = /** @type {((inputs?: Menu_DuplicateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_DuplicateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_duplicate(inputs)
	return __en.menu_duplicate(inputs)
});
/**
* | output |
* | --- |
* | "Export as PNG" |
*
* @param {Menu_Export_ImageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_export_image = /** @type {((inputs?: Menu_Export_ImageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Export_ImageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_export_image(inputs)
	return __en.menu_export_image(inputs)
});
/**
* | output |
* | --- |
* | "Export as PDF document…" |
*
* @param {Menu_Export_PdfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_export_pdf = /** @type {((inputs?: Menu_Export_PdfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Export_PdfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_export_pdf(inputs)
	return __en.menu_export_pdf(inputs)
});
/**
* | output |
* | --- |
* | "Find and replace…" |
*
* @param {Menu_Find_ReplaceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_find_replace = /** @type {((inputs?: Menu_Find_ReplaceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Find_ReplaceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_find_replace(inputs)
	return __en.menu_find_replace(inputs)
});
/**
* | output |
* | --- |
* | "Go to component {name}" |
*
* @param {Menu_Go_ComponentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_go_component = /** @type {((inputs: Menu_Go_ComponentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Go_ComponentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_go_component(inputs)
	return __en.menu_go_component(inputs)
});
/**
* | output |
* | --- |
* | "Group" |
*
* @param {Menu_GroupInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_group = /** @type {((inputs?: Menu_GroupInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_GroupInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_group(inputs)
	return __en.menu_group(inputs)
});
/**
* | output |
* | --- |
* | "Only layers of the same frame can be grouped, screens cannot" |
*
* @param {Menu_Group_WarningInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_group_warning = /** @type {((inputs?: Menu_Group_WarningInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Group_WarningInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_group_warning(inputs)
	return __en.menu_group_warning(inputs)
});
/**
* | output |
* | --- |
* | "Hide others" |
*
* @param {Menu_Hide_OthersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_hide_others = /** @type {((inputs?: Menu_Hide_OthersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Hide_OthersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_hide_others(inputs)
	return __en.menu_hide_others(inputs)
});
/**
* | output |
* | --- |
* | "Hide panels" |
*
* @param {Menu_Hide_PanelsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_hide_panels = /** @type {((inputs?: Menu_Hide_PanelsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Hide_PanelsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_hide_panels(inputs)
	return __en.menu_hide_panels(inputs)
});
/**
* | output |
* | --- |
* | "Hide selection" |
*
* @param {Menu_Hide_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_hide_selection = /** @type {((inputs?: Menu_Hide_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Hide_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_hide_selection(inputs)
	return __en.menu_hide_selection(inputs)
});
/**
* | output |
* | --- |
* | "Keyboard shortcuts" |
*
* @param {Menu_Keyboard_ShortcutsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_keyboard_shortcuts = /** @type {((inputs?: Menu_Keyboard_ShortcutsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Keyboard_ShortcutsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_keyboard_shortcuts(inputs)
	return __en.menu_keyboard_shortcuts(inputs)
});
/**
* | output |
* | --- |
* | "Lock selection" |
*
* @param {Menu_Lock_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_lock_selection = /** @type {((inputs?: Menu_Lock_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Lock_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_lock_selection(inputs)
	return __en.menu_lock_selection(inputs)
});
/**
* | output |
* | --- |
* | "Make it the start screen" |
*
* @param {Menu_Make_StartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_make_start = /** @type {((inputs?: Menu_Make_StartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Make_StartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_make_start(inputs)
	return __en.menu_make_start(inputs)
});
/**
* | output |
* | --- |
* | "New design" |
*
* @param {Menu_New_DesignInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_new_design = /** @type {((inputs?: Menu_New_DesignInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_New_DesignInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_new_design(inputs)
	return __en.menu_new_design(inputs)
});
/**
* | output |
* | --- |
* | "Open file…" |
*
* @param {Menu_Open_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_open_file = /** @type {((inputs?: Menu_Open_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Open_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_open_file(inputs)
	return __en.menu_open_file(inputs)
});
/**
* | output |
* | --- |
* | "Projects…" |
*
* @param {Menu_Open_ProjectsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_open_projects = /** @type {((inputs?: Menu_Open_ProjectsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Open_ProjectsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_open_projects(inputs)
	return __en.menu_open_projects(inputs)
});
/**
* | output |
* | --- |
* | "Paste" |
*
* @param {Menu_PasteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_paste = /** @type {((inputs?: Menu_PasteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_PasteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_paste(inputs)
	return __en.menu_paste(inputs)
});
/**
* | output |
* | --- |
* | "Paste here" |
*
* @param {Menu_Paste_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_paste_here = /** @type {((inputs?: Menu_Paste_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Paste_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_paste_here(inputs)
	return __en.menu_paste_here(inputs)
});
/**
* | output |
* | --- |
* | "Paste style" |
*
* @param {Menu_Paste_StyleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_paste_style = /** @type {((inputs?: Menu_Paste_StyleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Paste_StyleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_paste_style(inputs)
	return __en.menu_paste_style(inputs)
});
/**
* | output |
* | --- |
* | "Preview from here" |
*
* @param {Menu_Preview_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_preview_here = /** @type {((inputs?: Menu_Preview_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Preview_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_preview_here(inputs)
	return __en.menu_preview_here(inputs)
});
/**
* | output |
* | --- |
* | "Push to the git provider" |
*
* @param {Menu_PushInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_push = /** @type {((inputs?: Menu_PushInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_PushInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_push(inputs)
	return __en.menu_push(inputs)
});
/**
* | output |
* | --- |
* | "Reset changes of this copy" |
*
* @param {Menu_Reset_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_reset_copy = /** @type {((inputs?: Menu_Reset_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Reset_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_reset_copy(inputs)
	return __en.menu_reset_copy(inputs)
});
/**
* | output |
* | --- |
* | "Reset feature hints" |
*
* @param {Menu_Reset_HintsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_reset_hints = /** @type {((inputs?: Menu_Reset_HintsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Reset_HintsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_reset_hints(inputs)
	return __en.menu_reset_hints(inputs)
});
/**
* | output |
* | --- |
* | "Save as .slate file" |
*
* @param {Menu_Save_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_save_file = /** @type {((inputs?: Menu_Save_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Save_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_save_file(inputs)
	return __en.menu_save_file(inputs)
});
/**
* | output |
* | --- |
* | "Save to project" |
*
* @param {Menu_Save_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_save_project = /** @type {((inputs?: Menu_Save_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Save_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_save_project(inputs)
	return __en.menu_save_project(inputs)
});
/**
* | output |
* | --- |
* | "New screen here" |
*
* @param {Menu_Screen_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_screen_here = /** @type {((inputs?: Menu_Screen_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Screen_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_screen_here(inputs)
	return __en.menu_screen_here(inputs)
});
/**
* | output |
* | --- |
* | "Search everything" |
*
* @param {Menu_Search_EverythingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_search_everything = /** @type {((inputs?: Menu_Search_EverythingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Search_EverythingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_search_everything(inputs)
	return __en.menu_search_everything(inputs)
});
/**
* | output |
* | --- |
* | "Select all" |
*
* @param {Menu_Select_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_select_all = /** @type {((inputs?: Menu_Select_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Select_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_select_all(inputs)
	return __en.menu_select_all(inputs)
});
/**
* | output |
* | --- |
* | "Select “{name}”" |
*
* @param {Menu_Select_LayerInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_select_layer = /** @type {((inputs: Menu_Select_LayerInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Select_LayerInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_select_layer(inputs)
	return __en.menu_select_layer(inputs)
});
/**
* | output |
* | --- |
* | "Select similar layers" |
*
* @param {Menu_Select_SimilarInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_select_similar = /** @type {((inputs?: Menu_Select_SimilarInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Select_SimilarInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_select_similar(inputs)
	return __en.menu_select_similar(inputs)
});
/**
* | output |
* | --- |
* | "Send backward" |
*
* @param {Menu_Send_BackwardInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_send_backward = /** @type {((inputs?: Menu_Send_BackwardInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Send_BackwardInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_send_backward(inputs)
	return __en.menu_send_backward(inputs)
});
/**
* | output |
* | --- |
* | "Settings" |
*
* @param {Menu_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_settings = /** @type {((inputs?: Menu_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_settings(inputs)
	return __en.menu_settings(inputs)
});
/**
* | output |
* | --- |
* | "Share on local network" |
*
* @param {Menu_Share_NetworkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_share_network = /** @type {((inputs?: Menu_Share_NetworkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Share_NetworkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_share_network(inputs)
	return __en.menu_share_network(inputs)
});
/**
* | output |
* | --- |
* | "Share link options…" |
*
* @param {Menu_Share_OptionsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_share_options = /** @type {((inputs?: Menu_Share_OptionsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Share_OptionsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_share_options(inputs)
	return __en.menu_share_options(inputs)
});
/**
* | output |
* | --- |
* | "Show all layers" |
*
* @param {Menu_Show_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_show_all = /** @type {((inputs?: Menu_Show_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Show_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_show_all(inputs)
	return __en.menu_show_all(inputs)
});
/**
* | output |
* | --- |
* | "Show on the canvas" |
*
* @param {Menu_Show_On_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_show_on_canvas = /** @type {((inputs?: Menu_Show_On_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Show_On_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_show_on_canvas(inputs)
	return __en.menu_show_on_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Show panels" |
*
* @param {Menu_Show_PanelsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_show_panels = /** @type {((inputs?: Menu_Show_PanelsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Show_PanelsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_show_panels(inputs)
	return __en.menu_show_panels(inputs)
});
/**
* | output |
* | --- |
* | "Show selection" |
*
* @param {Menu_Show_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_show_selection = /** @type {((inputs?: Menu_Show_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Show_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_show_selection(inputs)
	return __en.menu_show_selection(inputs)
});
/**
* | output |
* | --- |
* | "Tag for the agent" |
*
* @param {Menu_Tag_AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_tag_agent = /** @type {((inputs?: Menu_Tag_AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Tag_AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_tag_agent(inputs)
	return __en.menu_tag_agent(inputs)
});
/**
* | output |
* | --- |
* | "New text here" |
*
* @param {Menu_Text_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_text_here = /** @type {((inputs?: Menu_Text_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Text_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_text_here(inputs)
	return __en.menu_text_here(inputs)
});
/**
* | output |
* | --- |
* | "Ungroup" |
*
* @param {Menu_UngroupInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_ungroup = /** @type {((inputs?: Menu_UngroupInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_UngroupInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_ungroup(inputs)
	return __en.menu_ungroup(inputs)
});
/**
* | output |
* | --- |
* | "Unlock all layers" |
*
* @param {Menu_Unlock_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_unlock_all = /** @type {((inputs?: Menu_Unlock_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Unlock_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_unlock_all(inputs)
	return __en.menu_unlock_all(inputs)
});
/**
* | output |
* | --- |
* | "Unlock selection" |
*
* @param {Menu_Unlock_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_unlock_selection = /** @type {((inputs?: Menu_Unlock_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Unlock_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_unlock_selection(inputs)
	return __en.menu_unlock_selection(inputs)
});
/**
* | output |
* | --- |
* | "Version history" |
*
* @param {Menu_Version_HistoryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_version_history = /** @type {((inputs?: Menu_Version_HistoryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Version_HistoryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_version_history(inputs)
	return __en.menu_version_history(inputs)
});
/**
* | output |
* | --- |
* | "Welcome tour" |
*
* @param {Menu_Welcome_TourInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_welcome_tour = /** @type {((inputs?: Menu_Welcome_TourInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Welcome_TourInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_welcome_tour(inputs)
	return __en.menu_welcome_tour(inputs)
});
/**
* | output |
* | --- |
* | "Zoom to selection" |
*
* @param {Menu_Zoom_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const menu_zoom_selection = /** @type {((inputs?: Menu_Zoom_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Menu_Zoom_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.menu_zoom_selection(inputs)
	return __en.menu_zoom_selection(inputs)
});
/**
* | output |
* | --- |
* | "Messages (i18n)" |
*
* @param {Messages_I18nInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const messages_i18n = /** @type {((inputs?: Messages_I18nInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Messages_I18nInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.messages_i18n(inputs)
	return __en.messages_i18n(inputs)
});
/**
* | output |
* | --- |
* | "Download React messages.json" |
*
* @param {Messages_Json_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const messages_json_title = /** @type {((inputs?: Messages_Json_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Messages_Json_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.messages_json_title(inputs)
	return __en.messages_json_title(inputs)
});
/**
* | output |
* | --- |
* | "Download Java/Tabris properties bundle" |
*
* @param {Messages_Properties_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const messages_properties_title = /** @type {((inputs?: Messages_Properties_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Messages_Properties_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.messages_properties_title(inputs)
	return __en.messages_properties_title(inputs)
});
/**
* | output |
* | --- |
* | "Changed" |
*
* @param {News_ChangedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const news_changed = /** @type {((inputs?: News_ChangedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<News_ChangedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.news_changed(inputs)
	return __en.news_changed(inputs)
});
/**
* | output |
* | --- |
* | "Fixed" |
*
* @param {News_FixedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const news_fixed = /** @type {((inputs?: News_FixedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<News_FixedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.news_fixed(inputs)
	return __en.news_fixed(inputs)
});
/**
* | output |
* | --- |
* | "Show {count} more" |
*
* @param {News_MoreInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const news_more = /** @type {((inputs: News_MoreInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<News_MoreInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.news_more(inputs)
	return __en.news_more(inputs)
});
/**
* | output |
* | --- |
* | "New" |
*
* @param {News_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const news_new = /** @type {((inputs?: News_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<News_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.news_new(inputs)
	return __en.news_new(inputs)
});
/**
* | output |
* | --- |
* | "Notify me when an agent is done" |
*
* @param {Notify_AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const notify_agent = /** @type {((inputs?: Notify_AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Notify_AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.notify_agent(inputs)
	return __en.notify_agent(inputs)
});
/**
* | output |
* | --- |
* | "Open" |
*
* @param {OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const open = /** @type {((inputs?: OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.open(inputs)
	return __en.open(inputs)
});
/**
* | output |
* | --- |
* | "Open changelog" |
*
* @param {Open_ChangelogInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const open_changelog = /** @type {((inputs?: Open_ChangelogInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Open_ChangelogInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.open_changelog(inputs)
	return __en.open_changelog(inputs)
});
/**
* | output |
* | --- |
* | "Close" |
*
* @param {Palette_CloseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const palette_close = /** @type {((inputs?: Palette_CloseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Palette_CloseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.palette_close(inputs)
	return __en.palette_close(inputs)
});
/**
* | output |
* | --- |
* | "Navigate" |
*
* @param {Palette_NavigateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const palette_navigate = /** @type {((inputs?: Palette_NavigateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Palette_NavigateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.palette_navigate(inputs)
	return __en.palette_navigate(inputs)
});
/**
* | output |
* | --- |
* | "Nothing found" |
*
* @param {Palette_Nothing_FoundInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const palette_nothing_found = /** @type {((inputs?: Palette_Nothing_FoundInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Palette_Nothing_FoundInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.palette_nothing_found(inputs)
	return __en.palette_nothing_found(inputs)
});
/**
* | output |
* | --- |
* | "Open" |
*
* @param {Palette_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const palette_open = /** @type {((inputs?: Palette_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Palette_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.palette_open(inputs)
	return __en.palette_open(inputs)
});
/**
* | output |
* | --- |
* | "Pick" |
*
* @param {PickInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const pick = /** @type {((inputs?: PickInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<PickInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.pick(inputs)
	return __en.pick(inputs)
});
/**
* | output |
* | --- |
* | "Preview" |
*
* @param {PreviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview = /** @type {((inputs?: PreviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<PreviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview(inputs)
	return __en.preview(inputs)
});
/**
* | output |
* | --- |
* | "All" |
*
* @param {Preview_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_all = /** @type {((inputs?: Preview_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_all(inputs)
	return __en.preview_all(inputs)
});
/**
* | output |
* | --- |
* | "All devices next to each other" |
*
* @param {Preview_All_DevicesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_all_devices = /** @type {((inputs?: Preview_All_DevicesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_All_DevicesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_all_devices(inputs)
	return __en.preview_all_devices(inputs)
});
/**
* | output |
* | --- |
* | "The size the screen was drawn at" |
*
* @param {Preview_As_DesignedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_as_designed = /** @type {((inputs?: Preview_As_DesignedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_As_DesignedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_as_designed(inputs)
	return __en.preview_as_designed(inputs)
});
/**
* | output |
* | --- |
* | "{label} · {w} × {h}" |
*
* @param {Preview_CaptionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_caption = /** @type {((inputs: Preview_CaptionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_CaptionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_caption(inputs)
	return __en.preview_caption(inputs)
});
/**
* | output |
* | --- |
* | "Custom" |
*
* @param {Preview_CustomInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_custom = /** @type {((inputs?: Preview_CustomInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_CustomInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_custom(inputs)
	return __en.preview_custom(inputs)
});
/**
* | output |
* | --- |
* | "{count} cut off" |
*
* @param {Preview_Cut_OffInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_cut_off = /** @type {((inputs: Preview_Cut_OffInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_Cut_OffInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_cut_off(inputs)
	return __en.preview_cut_off(inputs)
});
/**
* | output |
* | --- |
* | "Dark" |
*
* @param {Preview_DarkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_dark = /** @type {((inputs?: Preview_DarkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_DarkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_dark(inputs)
	return __en.preview_dark(inputs)
});
/**
* | output |
* | --- |
* | "No screens yet. Add one in the Screens tab." |
*
* @param {Preview_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_empty = /** @type {((inputs?: Preview_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_empty(inputs)
	return __en.preview_empty(inputs)
});
/**
* | output |
* | --- |
* | "Language" |
*
* @param {Preview_LanguageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_language = /** @type {((inputs?: Preview_LanguageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_LanguageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_language(inputs)
	return __en.preview_language(inputs)
});
/**
* | output |
* | --- |
* | "Light" |
*
* @param {Preview_LightInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_light = /** @type {((inputs?: Preview_LightInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_LightInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_light(inputs)
	return __en.preview_light(inputs)
});
/**
* | output |
* | --- |
* | "Preview" |
*
* @param {Preview_RegionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_region = /** @type {((inputs?: Preview_RegionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_RegionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_region(inputs)
	return __en.preview_region(inputs)
});
/**
* | output |
* | --- |
* | "Screen" |
*
* @param {Preview_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_screen = /** @type {((inputs?: Preview_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_screen(inputs)
	return __en.preview_screen(inputs)
});
/**
* | output |
* | --- |
* | "Does not fit this viewport: {names}" |
*
* @param {Preview_Size_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_size_title = /** @type {((inputs: Preview_Size_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_Size_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_size_title(inputs)
	return __en.preview_size_title(inputs)
});
/**
* | output |
* | --- |
* | "Screen state" |
*
* @param {Preview_StateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_state = /** @type {((inputs?: Preview_StateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_StateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_state(inputs)
	return __en.preview_state(inputs)
});
/**
* | output |
* | --- |
* | "Preview theme" |
*
* @param {Preview_ThemeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_theme = /** @type {((inputs?: Preview_ThemeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_ThemeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_theme(inputs)
	return __en.preview_theme(inputs)
});
/**
* | output |
* | --- |
* | "Preview (P)" |
*
* @param {Preview_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_title = /** @type {((inputs?: Preview_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_title(inputs)
	return __en.preview_title(inputs)
});
/**
* | output |
* | --- |
* | "Viewport" |
*
* @param {Preview_ViewportInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_viewport = /** @type {((inputs?: Preview_ViewportInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_ViewportInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_viewport(inputs)
	return __en.preview_viewport(inputs)
});
/**
* | output |
* | --- |
* | "Preview: viewport, screen and state" |
*
* @param {Preview_Viewport_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_viewport_title = /** @type {((inputs?: Preview_Viewport_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_Viewport_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_viewport_title(inputs)
	return __en.preview_viewport_title(inputs)
});
/**
* | output |
* | --- |
* | "Viewport width" |
*
* @param {Preview_WidthInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_width = /** @type {((inputs?: Preview_WidthInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_WidthInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_width(inputs)
	return __en.preview_width(inputs)
});
/**
* | output |
* | --- |
* | "Drag to any width" |
*
* @param {Preview_Width_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const preview_width_title = /** @type {((inputs?: Preview_Width_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Preview_Width_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.preview_width_title(inputs)
	return __en.preview_width_title(inputs)
});
/**
* | output |
* | --- |
* | "Project file" |
*
* @param {Project_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_file = /** @type {((inputs?: Project_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_file(inputs)
	return __en.project_file(inputs)
});
/**
* | output |
* | --- |
* | "Clone project" |
*
* @param {Project_Wizard_CloneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_clone = /** @type {((inputs?: Project_Wizard_CloneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CloneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_clone(inputs)
	return __en.project_wizard_clone(inputs)
});
/**
* | output |
* | --- |
* | "Cloning…" |
*
* @param {Project_Wizard_CloningInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_cloning = /** @type {((inputs?: Project_Wizard_CloningInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CloningInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_cloning(inputs)
	return __en.project_wizard_cloning(inputs)
});
/**
* | output |
* | --- |
* | "From code" |
*
* @param {Project_Wizard_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_code = /** @type {((inputs?: Project_Wizard_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_code(inputs)
	return __en.project_wizard_code(inputs)
});
/**
* | output |
* | --- |
* | "Connect code" |
*
* @param {Project_Wizard_ConnectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_connect = /** @type {((inputs?: Project_Wizard_ConnectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_ConnectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_connect(inputs)
	return __en.project_wizard_connect(inputs)
});
/**
* | output |
* | --- |
* | "Connecting…" |
*
* @param {Project_Wizard_ConnectingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_connecting = /** @type {((inputs?: Project_Wizard_ConnectingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_ConnectingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_connecting(inputs)
	return __en.project_wizard_connecting(inputs)
});
/**
* | output |
* | --- |
* | "Copying…" |
*
* @param {Project_Wizard_CopyingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_copying = /** @type {((inputs?: Project_Wizard_CopyingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CopyingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_copying(inputs)
	return __en.project_wizard_copying(inputs)
});
/**
* | output |
* | --- |
* | "Create project" |
*
* @param {Project_Wizard_CreateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_create = /** @type {((inputs?: Project_Wizard_CreateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CreateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_create(inputs)
	return __en.project_wizard_create(inputs)
});
/**
* | output |
* | --- |
* | "Creating…" |
*
* @param {Project_Wizard_CreatingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_creating = /** @type {((inputs?: Project_Wizard_CreatingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_CreatingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_creating(inputs)
	return __en.project_wizard_creating(inputs)
});
/**
* | output |
* | --- |
* | "Copy folder" |
*
* @param {Project_Wizard_FolderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_folder = /** @type {((inputs?: Project_Wizard_FolderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_FolderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_folder(inputs)
	return __en.project_wizard_folder(inputs)
});
/**
* | output |
* | --- |
* | "From git" |
*
* @param {Project_Wizard_GitInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_git = /** @type {((inputs?: Project_Wizard_GitInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_GitInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_git(inputs)
	return __en.project_wizard_git(inputs)
});
/**
* | output |
* | --- |
* | "Pick the folder of an app. Nothing in it is copied or changed: Slate reads its screens (Java pages and JSONForms) and keeps the designs in a workspace of its..." |
*
* @param {Project_Wizard_Hint_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_hint_code = /** @type {((inputs?: Project_Wizard_Hint_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Hint_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_hint_code(inputs)
	return __en.project_wizard_hint_code(inputs)
});
/**
* | output |
* | --- |
* | "Copies a folder of designs into the workspace." |
*
* @param {Project_Wizard_Hint_FolderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_hint_folder = /** @type {((inputs?: Project_Wizard_Hint_FolderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Hint_FolderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_hint_folder(inputs)
	return __en.project_wizard_hint_folder(inputs)
});
/**
* | output |
* | --- |
* | "Import folder" |
*
* @param {Project_Wizard_ImportInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_import = /** @type {((inputs?: Project_Wizard_ImportInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_ImportInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_import(inputs)
	return __en.project_wizard_import(inputs)
});
/**
* | output |
* | --- |
* | "Address of the running web app (optional)" |
*
* @param {Project_Wizard_Live_UrlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_live_url = /** @type {((inputs?: Project_Wizard_Live_UrlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Live_UrlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_live_url(inputs)
	return __en.project_wizard_live_url(inputs)
});
/**
* | output |
* | --- |
* | "Look (optional)" |
*
* @param {Project_Wizard_LookInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_look = /** @type {((inputs?: Project_Wizard_LookInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_LookInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_look(inputs)
	return __en.project_wizard_look(inputs)
});
/**
* | output |
* | --- |
* | "Project name" |
*
* @param {Project_Wizard_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_name = /** @type {((inputs?: Project_Wizard_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_name(inputs)
	return __en.project_wizard_name(inputs)
});
/**
* | output |
* | --- |
* | "Pick a folder first." |
*
* @param {Project_Wizard_Need_FolderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_need_folder = /** @type {((inputs?: Project_Wizard_Need_FolderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Need_FolderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_need_folder(inputs)
	return __en.project_wizard_need_folder(inputs)
});
/**
* | output |
* | --- |
* | "Paste a repository URL first." |
*
* @param {Project_Wizard_Need_UrlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_need_url = /** @type {((inputs?: Project_Wizard_Need_UrlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Need_UrlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_need_url(inputs)
	return __en.project_wizard_need_url(inputs)
});
/**
* | output |
* | --- |
* | "New project" |
*
* @param {Project_Wizard_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_new = /** @type {((inputs?: Project_Wizard_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_new(inputs)
	return __en.project_wizard_new(inputs)
});
/**
* | output |
* | --- |
* | "No template matches that search." |
*
* @param {Project_Wizard_No_MatchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_no_match = /** @type {((inputs?: Project_Wizard_No_MatchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_No_MatchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_no_match(inputs)
	return __en.project_wizard_no_match(inputs)
});
/**
* | output |
* | --- |
* | "No starter design" |
*
* @param {Project_Wizard_No_StarterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_no_starter = /** @type {((inputs?: Project_Wizard_No_StarterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_No_StarterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_no_starter(inputs)
	return __en.project_wizard_no_starter(inputs)
});
/**
* | output |
* | --- |
* | "Project" |
*
* @param {Project_Wizard_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_project = /** @type {((inputs?: Project_Wizard_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_project(inputs)
	return __en.project_wizard_project(inputs)
});
/**
* | output |
* | --- |
* | "Optional - the repository's name" |
*
* @param {Project_Wizard_Repo_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_repo_name = /** @type {((inputs?: Project_Wizard_Repo_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Repo_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_repo_name(inputs)
	return __en.project_wizard_repo_name(inputs)
});
/**
* | output |
* | --- |
* | "Repository URL" |
*
* @param {Project_Wizard_Repo_UrlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_repo_url = /** @type {((inputs?: Project_Wizard_Repo_UrlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Repo_UrlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_repo_url(inputs)
	return __en.project_wizard_repo_url(inputs)
});
/**
* | output |
* | --- |
* | "Search templates" |
*
* @param {Project_Wizard_SearchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_search = /** @type {((inputs?: Project_Wizard_SearchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_SearchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_search(inputs)
	return __en.project_wizard_search(inputs)
});
/**
* | output |
* | --- |
* | "Starter template" |
*
* @param {Project_Wizard_StarterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_starter = /** @type {((inputs?: Project_Wizard_StarterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_StarterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_starter(inputs)
	return __en.project_wizard_starter(inputs)
});
/**
* | output |
* | --- |
* | "Starter design (optional)" |
*
* @param {Project_Wizard_Starter_OptionalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const project_wizard_starter_optional = /** @type {((inputs?: Project_Wizard_Starter_OptionalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Project_Wizard_Starter_OptionalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.project_wizard_starter_optional(inputs)
	return __en.project_wizard_starter_optional(inputs)
});
/**
* | output |
* | --- |
* | "Projects" |
*
* @param {ProjectsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects = /** @type {((inputs?: ProjectsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ProjectsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects(inputs)
	return __en.projects(inputs)
});
/**
* | output |
* | --- |
* | "{count} projects" |
*
* @param {Projects_Count_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_count_many = /** @type {((inputs: Projects_Count_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Count_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_count_many(inputs)
	return __en.projects_count_many(inputs)
});
/**
* | output |
* | --- |
* | "{count} project" |
*
* @param {Projects_Count_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_count_one = /** @type {((inputs: Projects_Count_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Count_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_count_one(inputs)
	return __en.projects_count_one(inputs)
});
/**
* | output |
* | --- |
* | "Create one from a template, or connect the code of an app to design with its real screens." |
*
* @param {Projects_Empty_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_empty_copy = /** @type {((inputs?: Projects_Empty_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Empty_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_empty_copy(inputs)
	return __en.projects_empty_copy(inputs)
});
/**
* | output |
* | --- |
* | "No projects yet" |
*
* @param {Projects_Empty_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_empty_title = /** @type {((inputs?: Projects_Empty_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Empty_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_empty_title(inputs)
	return __en.projects_empty_title(inputs)
});
/**
* | output |
* | --- |
* | "Import project" |
*
* @param {Projects_ImportInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_import = /** @type {((inputs?: Projects_ImportInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_ImportInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_import(inputs)
	return __en.projects_import(inputs)
});
/**
* | output |
* | --- |
* | "Loading projects…" |
*
* @param {Projects_LoadingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_loading = /** @type {((inputs?: Projects_LoadingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_LoadingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_loading(inputs)
	return __en.projects_loading(inputs)
});
/**
* | output |
* | --- |
* | "New project" |
*
* @param {Projects_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_new = /** @type {((inputs?: Projects_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_new(inputs)
	return __en.projects_new(inputs)
});
/**
* | output |
* | --- |
* | "bun run dev" |
*
* @param {Projects_Offline_CommandInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_offline_command = /** @type {((inputs?: Projects_Offline_CommandInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Offline_CommandInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_offline_command(inputs)
	return __en.projects_offline_command(inputs)
});
/**
* | output |
* | --- |
* | "and open the editor there." |
*
* @param {Projects_Offline_TailInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_offline_tail = /** @type {((inputs?: Projects_Offline_TailInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Offline_TailInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_offline_tail(inputs)
	return __en.projects_offline_tail(inputs)
});
/**
* | output |
* | --- |
* | "This single-file copy works on its own. Workspace projects, versions and codebases need the Slate server - run" |
*
* @param {Projects_Offline_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_offline_text = /** @type {((inputs?: Projects_Offline_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Offline_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_offline_text(inputs)
	return __en.projects_offline_text(inputs)
});
/**
* | output |
* | --- |
* | "Projects need the local server" |
*
* @param {Projects_Offline_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_offline_title = /** @type {((inputs?: Projects_Offline_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_Offline_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_offline_title(inputs)
	return __en.projects_offline_title(inputs)
});
/**
* | output |
* | --- |
* | "Refresh projects" |
*
* @param {Projects_RefreshInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_refresh = /** @type {((inputs?: Projects_RefreshInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_RefreshInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_refresh(inputs)
	return __en.projects_refresh(inputs)
});
/**
* | output |
* | --- |
* | "Workspace" |
*
* @param {Projects_WorkspaceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const projects_workspace = /** @type {((inputs?: Projects_WorkspaceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Projects_WorkspaceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.projects_workspace(inputs)
	return __en.projects_workspace(inputs)
});
/**
* | output |
* | --- |
* | "Quick tip · {label}" |
*
* @param {Quick_TipInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const quick_tip = /** @type {((inputs: Quick_TipInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Quick_TipInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.quick_tip(inputs)
	return __en.quick_tip(inputs)
});
/**
* | output |
* | --- |
* | "Recovery snapshots" |
*
* @param {Recovery_SnapshotsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const recovery_snapshots = /** @type {((inputs?: Recovery_SnapshotsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Recovery_SnapshotsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.recovery_snapshots(inputs)
	return __en.recovery_snapshots(inputs)
});
/**
* | output |
* | --- |
* | "Redo" |
*
* @param {RedoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const redo = /** @type {((inputs?: RedoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<RedoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.redo(inputs)
	return __en.redo(inputs)
});
/**
* | output |
* | --- |
* | "Redo {label} ({key})" |
*
* @param {Redo_Named_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const redo_named_title = /** @type {((inputs: Redo_Named_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Redo_Named_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.redo_named_title(inputs)
	return __en.redo_named_title(inputs)
});
/**
* | output |
* | --- |
* | "Redo ({key})" |
*
* @param {Redo_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const redo_title = /** @type {((inputs: Redo_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Redo_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.redo_title(inputs)
	return __en.redo_title(inputs)
});
/**
* | output |
* | --- |
* | "Reload" |
*
* @param {ReloadInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const reload = /** @type {((inputs?: ReloadInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ReloadInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.reload(inputs)
	return __en.reload(inputs)
});
/**
* | output |
* | --- |
* | "Reload the page" |
*
* @param {Reload_PageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const reload_page = /** @type {((inputs?: Reload_PageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Reload_PageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.reload_page(inputs)
	return __en.reload_page(inputs)
});
/**
* | output |
* | --- |
* | "Add" |
*
* @param {Req_AddInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_add = /** @type {((inputs?: Req_AddInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_AddInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_add(inputs)
	return __en.req_add(inputs)
});
/**
* | output |
* | --- |
* | "What does the design have to do? Paste a list to add many" |
*
* @param {Req_Add_PlaceholderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_add_placeholder = /** @type {((inputs?: Req_Add_PlaceholderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Add_PlaceholderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_add_placeholder(inputs)
	return __en.req_add_placeholder(inputs)
});
/**
* | output |
* | --- |
* | "All" |
*
* @param {Req_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_all = /** @type {((inputs?: Req_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_all(inputs)
	return __en.req_all(inputs)
});
/**
* | output |
* | --- |
* | "Connect to see its title" |
*
* @param {Req_Connect_For_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_connect_for_title = /** @type {((inputs?: Req_Connect_For_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Connect_For_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_connect_for_title(inputs)
	return __en.req_connect_for_title(inputs)
});
/**
* | output |
* | --- |
* | "{ref} is covered by {count} layers now" |
*
* @param {Req_Covered_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_covered_many = /** @type {((inputs: Req_Covered_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Covered_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_covered_many(inputs)
	return __en.req_covered_many(inputs)
});
/**
* | output |
* | --- |
* | "{ref} is covered by the selected layer now" |
*
* @param {Req_Covered_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_covered_one = /** @type {((inputs: Req_Covered_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Covered_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_covered_one(inputs)
	return __en.req_covered_one(inputs)
});
/**
* | output |
* | --- |
* | "Delete {id}" |
*
* @param {Req_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_delete = /** @type {((inputs: Req_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_delete(inputs)
	return __en.req_delete(inputs)
});
/**
* | output |
* | --- |
* | "Delete this requirement and its links" |
*
* @param {Req_Delete_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_delete_hint = /** @type {((inputs?: Req_Delete_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Delete_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_delete_hint(inputs)
	return __en.req_delete_hint(inputs)
});
/**
* | output |
* | --- |
* | "Designed" |
*
* @param {Req_DesignedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_designed = /** @type {((inputs?: Req_DesignedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_DesignedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_designed(inputs)
	return __en.req_designed(inputs)
});
/**
* | output |
* | --- |
* | "Details" |
*
* @param {Req_DetailsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_details = /** @type {((inputs?: Req_DetailsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_DetailsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_details(inputs)
	return __en.req_details(inputs)
});
/**
* | output |
* | --- |
* | "Say when it counts as done, or move it to a group" |
*
* @param {Req_Details_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_details_hint = /** @type {((inputs?: Req_Details_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Details_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_details_hint(inputs)
	return __en.req_details_hint(inputs)
});
/**
* | output |
* | --- |
* | "Details of {id}" |
*
* @param {Req_Details_OfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_details_of = /** @type {((inputs: Req_Details_OfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Details_OfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_details_of(inputs)
	return __en.req_details_of(inputs)
});
/**
* | output |
* | --- |
* | "What has to be true for it to count as done" |
*
* @param {Req_Done_WhenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_done_when = /** @type {((inputs?: Req_Done_WhenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Done_WhenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_done_when(inputs)
	return __en.req_done_when(inputs)
});
/**
* | output |
* | --- |
* | "Not in this design any more" |
*
* @param {Req_GoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_gone = /** @type {((inputs?: Req_GoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_GoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_gone(inputs)
	return __en.req_gone(inputs)
});
/**
* | output |
* | --- |
* | "Group" |
*
* @param {Req_GroupInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_group = /** @type {((inputs?: Req_GroupInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_GroupInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_group(inputs)
	return __en.req_group(inputs)
});
/**
* | output |
* | --- |
* | "Group of the new requirement" |
*
* @param {Req_Group_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_group_new = /** @type {((inputs?: Req_Group_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Group_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_group_new(inputs)
	return __en.req_group_new(inputs)
});
/**
* | output |
* | --- |
* | "Group of {id}" |
*
* @param {Req_Group_OfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_group_of = /** @type {((inputs: Req_Group_OfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Group_OfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_group_of(inputs)
	return __en.req_group_of(inputs)
});
/**
* | output |
* | --- |
* | "Group (optional)" |
*
* @param {Req_Group_OptionalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_group_optional = /** @type {((inputs?: Req_Group_OptionalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Group_OptionalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_group_optional(inputs)
	return __en.req_group_optional(inputs)
});
/**
* | output |
* | --- |
* | "Link on canvas" |
*
* @param {Req_Link_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_link_canvas = /** @type {((inputs?: Req_Link_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Link_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_link_canvas(inputs)
	return __en.req_link_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Link on canvas: click the layers that cover this" |
*
* @param {Req_Link_Canvas_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_link_canvas_hint = /** @type {((inputs?: Req_Link_Canvas_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Link_Canvas_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_link_canvas_hint(inputs)
	return __en.req_link_canvas_hint(inputs)
});
/**
* | output |
* | --- |
* | "Link selection" |
*
* @param {Req_Link_SelectionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_link_selection = /** @type {((inputs?: Req_Link_SelectionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Link_SelectionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_link_selection(inputs)
	return __en.req_link_selection(inputs)
});
/**
* | output |
* | --- |
* | "Link: the selected layers cover this" |
*
* @param {Req_Link_Selection_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_link_selection_hint = /** @type {((inputs?: Req_Link_Selection_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Link_Selection_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_link_selection_hint(inputs)
	return __en.req_link_selection_hint(inputs)
});
/**
* | output |
* | --- |
* | "New requirement" |
*
* @param {Req_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_new = /** @type {((inputs?: Req_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_new(inputs)
	return __en.req_new(inputs)
});
/**
* | output |
* | --- |
* | "New screen" |
*
* @param {Req_New_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_new_screen = /** @type {((inputs?: Req_New_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_New_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_new_screen(inputs)
	return __en.req_new_screen(inputs)
});
/**
* | output |
* | --- |
* | "Add a screen for this" |
*
* @param {Req_New_Screen_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_new_screen_hint = /** @type {((inputs?: Req_New_Screen_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_New_Screen_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_new_screen_hint(inputs)
	return __en.req_new_screen_hint(inputs)
});
/**
* | output |
* | --- |
* | "Without an epic" |
*
* @param {Req_No_EpicInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_no_epic = /** @type {((inputs?: Req_No_EpicInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_No_EpicInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_no_epic(inputs)
	return __en.req_no_epic(inputs)
});
/**
* | output |
* | --- |
* | "No requirements yet" |
*
* @param {Req_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_none = /** @type {((inputs?: Req_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_none(inputs)
	return __en.req_none(inputs)
});
/**
* | output |
* | --- |
* | "Nothing here fits the filter" |
*
* @param {Req_None_FitInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_none_fit = /** @type {((inputs?: Req_None_FitInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_None_FitInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_none_fit(inputs)
	return __en.req_none_fit(inputs)
});
/**
* | output |
* | --- |
* | "Nothing found in these sources" |
*
* @param {Req_None_FoundInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_none_found = /** @type {((inputs?: Req_None_FoundInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_None_FoundInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_none_found(inputs)
	return __en.req_none_found(inputs)
});
/**
* | output |
* | --- |
* | "Write down what the design has to do, then link it to the layers that cover it." |
*
* @param {Req_None_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_none_hint = /** @type {((inputs?: Req_None_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_None_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_none_hint(inputs)
	return __en.req_none_hint(inputs)
});
/**
* | output |
* | --- |
* | "Not found, or you may not see it" |
*
* @param {Req_Not_FoundInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_not_found = /** @type {((inputs?: Req_Not_FoundInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Not_FoundInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_not_found(inputs)
	return __en.req_not_found(inputs)
});
/**
* | output |
* | --- |
* | "Only known in the design" |
*
* @param {Req_Only_HereInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_only_here = /** @type {((inputs?: Req_Only_HereInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Only_HereInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_only_here(inputs)
	return __en.req_only_here(inputs)
});
/**
* | output |
* | --- |
* | "Not designed" |
*
* @param {Req_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_open = /** @type {((inputs?: Req_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_open(inputs)
	return __en.req_open(inputs)
});
/**
* | output |
* | --- |
* | "Open {type} in {place}" |
*
* @param {Req_Open_InInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_open_in = /** @type {((inputs: Req_Open_InInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Open_InInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_open_in(inputs)
	return __en.req_open_in(inputs)
});
/**
* | output |
* | --- |
* | "Written in this design" |
*
* @param {Req_OwnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_own = /** @type {((inputs?: Req_OwnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_OwnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_own(inputs)
	return __en.req_own(inputs)
});
/**
* | output |
* | --- |
* | "There is already a screen \"{name}\": select it and link the story" |
*
* @param {Req_Screen_ExistsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_screen_exists = /** @type {((inputs: Req_Screen_ExistsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Screen_ExistsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_screen_exists(inputs)
	return __en.req_screen_exists(inputs)
});
/**
* | output |
* | --- |
* | "Search" |
*
* @param {Req_SearchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_search = /** @type {((inputs?: Req_SearchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_SearchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_search(inputs)
	return __en.req_search(inputs)
});
/**
* | output |
* | --- |
* | "Search the requirements" |
*
* @param {Req_Search_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_search_label = /** @type {((inputs?: Req_Search_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Search_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_search_label(inputs)
	return __en.req_search_label(inputs)
});
/**
* | output |
* | --- |
* | "Show" |
*
* @param {Req_ShowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_show = /** @type {((inputs?: Req_ShowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_ShowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_show(inputs)
	return __en.req_show(inputs)
});
/**
* | output |
* | --- |
* | "{name}, a step of its story" |
*
* @param {Req_Story_StepInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_story_step = /** @type {((inputs: Req_Story_StepInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Story_StepInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_story_step(inputs)
	return __en.req_story_step(inputs)
});
/**
* | output |
* | --- |
* | "Requirements" |
*
* @param {Req_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_title = /** @type {((inputs?: Req_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_title(inputs)
	return __en.req_title(inputs)
});
/**
* | output |
* | --- |
* | "Title of {id}" |
*
* @param {Req_Title_OfInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_title_of = /** @type {((inputs: Req_Title_OfInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Title_OfInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_title_of(inputs)
	return __en.req_title_of(inputs)
});
/**
* | output |
* | --- |
* | "{name} does not cover {ref}" |
*
* @param {Req_UnlinkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_unlink = /** @type {((inputs: Req_UnlinkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_UnlinkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_unlink(inputs)
	return __en.req_unlink(inputs)
});
/**
* | output |
* | --- |
* | "Write the steps" |
*
* @param {Req_Write_StepsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_write_steps = /** @type {((inputs?: Req_Write_StepsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Write_StepsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_write_steps(inputs)
	return __en.req_write_steps(inputs)
});
/**
* | output |
* | --- |
* | "Write down the way through the screens" |
*
* @param {Req_Write_Steps_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const req_write_steps_hint = /** @type {((inputs?: Req_Write_Steps_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Req_Write_Steps_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.req_write_steps_hint(inputs)
	return __en.req_write_steps_hint(inputs)
});
/**
* | output |
* | --- |
* | "Reset" |
*
* @param {ResetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const reset = /** @type {((inputs?: ResetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ResetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.reset(inputs)
	return __en.reset(inputs)
});
/**
* | output |
* | --- |
* | "Restart" |
*
* @param {RestartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const restart = /** @type {((inputs?: RestartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<RestartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.restart(inputs)
	return __en.restart(inputs)
});
/**
* | output |
* | --- |
* | "Go to the start screen" |
*
* @param {Restart_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const restart_title = /** @type {((inputs?: Restart_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Restart_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.restart_title(inputs)
	return __en.restart_title(inputs)
});
/**
* | output |
* | --- |
* | "Results" |
*
* @param {ResultsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const results = /** @type {((inputs?: ResultsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ResultsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.results(inputs)
	return __en.results(inputs)
});
/**
* | output |
* | --- |
* | "Revert" |
*
* @param {RevertInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const revert = /** @type {((inputs?: RevertInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<RevertInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.revert(inputs)
	return __en.revert(inputs)
});
/**
* | output |
* | --- |
* | "Comments" |
*
* @param {Review_CommentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const review_comments = /** @type {((inputs?: Review_CommentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Review_CommentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.review_comments(inputs)
	return __en.review_comments(inputs)
});
/**
* | output |
* | --- |
* | "Open editor" |
*
* @param {Review_EditInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const review_edit = /** @type {((inputs?: Review_EditInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Review_EditInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.review_edit(inputs)
	return __en.review_edit(inputs)
});
/**
* | output |
* | --- |
* | "Open a copy of this design in the editor" |
*
* @param {Review_Edit_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const review_edit_title = /** @type {((inputs?: Review_Edit_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Review_Edit_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.review_edit_title(inputs)
	return __en.review_edit_title(inputs)
});
/**
* | output |
* | --- |
* | "Button" |
*
* @param {Role_ButtonInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const role_button = /** @type {((inputs?: Role_ButtonInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Role_ButtonInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.role_button(inputs)
	return __en.role_button(inputs)
});
/**
* | output |
* | --- |
* | "Control" |
*
* @param {Role_ControlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const role_control = /** @type {((inputs?: Role_ControlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Role_ControlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.role_control(inputs)
	return __en.role_control(inputs)
});
/**
* | output |
* | --- |
* | "Field" |
*
* @param {Role_FieldInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const role_field = /** @type {((inputs?: Role_FieldInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Role_FieldInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.role_field(inputs)
	return __en.role_field(inputs)
});
/**
* | output |
* | --- |
* | "Link" |
*
* @param {Role_LinkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const role_link = /** @type {((inputs?: Role_LinkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Role_LinkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.role_link(inputs)
	return __en.role_link(inputs)
});
/**
* | output |
* | --- |
* | "Drag right to place a vertical guide" |
*
* @param {Ruler_Left_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const ruler_left_title = /** @type {((inputs?: Ruler_Left_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Ruler_Left_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.ruler_left_title(inputs)
	return __en.ruler_left_title(inputs)
});
/**
* | output |
* | --- |
* | "Drag down to place a horizontal guide" |
*
* @param {Ruler_Top_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const ruler_top_title = /** @type {((inputs?: Ruler_Top_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Ruler_Top_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.ruler_top_title(inputs)
	return __en.ruler_top_title(inputs)
});
/**
* | output |
* | --- |
* | "Rust · egui" |
*
* @param {Rust_EguiInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const rust_egui = /** @type {((inputs?: Rust_EguiInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Rust_EguiInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.rust_egui(inputs)
	return __en.rust_egui(inputs)
});
/**
* | output |
* | --- |
* | "Autosave is on." |
*
* @param {Save_Autosave_OnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_autosave_on = /** @type {((inputs?: Save_Autosave_OnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Autosave_OnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_autosave_on(inputs)
	return __en.save_autosave_on(inputs)
});
/**
* | output |
* | --- |
* | "· local copy {time}" |
*
* @param {Save_Local_TimeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_local_time = /** @type {((inputs: Save_Local_TimeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Local_TimeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_local_time(inputs)
	return __en.save_local_time(inputs)
});
/**
* | output |
* | --- |
* | "Kept in this browser at {time}. Click for recovery snapshots." |
*
* @param {Save_Local_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_local_title = /** @type {((inputs: Save_Local_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Local_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_local_title(inputs)
	return __en.save_local_title(inputs)
});
/**
* | output |
* | --- |
* | "Kept in this browser." |
*
* @param {Save_Local_Title_UnknownInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_local_title_unknown = /** @type {((inputs?: Save_Local_Title_UnknownInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Local_Title_UnknownInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_local_title_unknown(inputs)
	return __en.save_local_title_unknown(inputs)
});
/**
* | output |
* | --- |
* | "Not saved locally" |
*
* @param {Save_Not_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_not_local = /** @type {((inputs?: Save_Not_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Not_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_not_local(inputs)
	return __en.save_not_local(inputs)
});
/**
* | output |
* | --- |
* | "This design is too big for browser storage. Save it as a file or to a project." |
*
* @param {Save_Not_Local_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_not_local_title = /** @type {((inputs?: Save_Not_Local_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Not_Local_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_not_local_title(inputs)
	return __en.save_not_local_title(inputs)
});
/**
* | output |
* | --- |
* | "{path} is saved{time}.{autosave} Click for recovery snapshots." |
*
* @param {Save_Project_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_project_title = /** @type {((inputs: Save_Project_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Project_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_project_title(inputs)
	return __en.save_project_title(inputs)
});
/**
* | output |
* | --- |
* | "Saved to project" |
*
* @param {Save_Saved_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_saved_project = /** @type {((inputs?: Save_Saved_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Saved_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_saved_project(inputs)
	return __en.save_saved_project(inputs)
});
/**
* | output |
* | --- |
* | "Saved to project (not in browser)" |
*
* @param {Save_Saved_Project_Not_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_saved_project_not_local = /** @type {((inputs?: Save_Saved_Project_Not_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Saved_Project_Not_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_saved_project_not_local(inputs)
	return __en.save_saved_project_not_local(inputs)
});
/**
* | output |
* | --- |
* | "Saving locally…" |
*
* @param {Save_Saving_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_saving_local = /** @type {((inputs?: Save_Saving_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Saving_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_saving_local(inputs)
	return __en.save_saving_local(inputs)
});
/**
* | output |
* | --- |
* | "Kept in this browser in a moment." |
*
* @param {Save_Saving_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_saving_title = /** @type {((inputs?: Save_Saving_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Saving_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_saving_title(inputs)
	return __en.save_saving_title(inputs)
});
/**
* | output |
* | --- |
* | "Save status: {label}" |
*
* @param {Save_Status_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_status_label = /** @type {((inputs: Save_Status_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Status_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_status_label(inputs)
	return __en.save_status_label(inputs)
});
/**
* | output |
* | --- |
* | "Unsaved changes" |
*
* @param {Save_UnsavedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_unsaved = /** @type {((inputs?: Save_UnsavedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_UnsavedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_unsaved(inputs)
	return __en.save_unsaved(inputs)
});
/**
* | output |
* | --- |
* | "{path} has unsaved changes. Click to save now." |
*
* @param {Save_Unsaved_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const save_unsaved_title = /** @type {((inputs: Save_Unsaved_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Save_Unsaved_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.save_unsaved_title(inputs)
	return __en.save_unsaved_title(inputs)
});
/**
* | output |
* | --- |
* | "Saved locally" |
*
* @param {Saved_LocallyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const saved_locally = /** @type {((inputs?: Saved_LocallyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Saved_LocallyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.saved_locally(inputs)
	return __en.saved_locally(inputs)
});
/**
* | output |
* | --- |
* | "Add screen" |
*
* @param {Screens_AddInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_add = /** @type {((inputs?: Screens_AddInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_AddInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_add(inputs)
	return __en.screens_add(inputs)
});
/**
* | output |
* | --- |
* | "New screen name" |
*
* @param {Screens_Add_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_add_name = /** @type {((inputs?: Screens_Add_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Add_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_add_name(inputs)
	return __en.screens_add_name(inputs)
});
/**
* | output |
* | --- |
* | "Add state" |
*
* @param {Screens_Add_StateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_add_state = /** @type {((inputs?: Screens_Add_StateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Add_StateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_add_state(inputs)
	return __en.screens_add_state(inputs)
});
/**
* | output |
* | --- |
* | "New state name" |
*
* @param {Screens_Add_State_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_add_state_name = /** @type {((inputs?: Screens_Add_State_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Add_State_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_add_state_name(inputs)
	return __en.screens_add_state_name(inputs)
});
/**
* | output |
* | --- |
* | "BPMN 2.0" |
*
* @param {Screens_BpmnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_bpmn = /** @type {((inputs?: Screens_BpmnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_BpmnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_bpmn(inputs)
	return __en.screens_bpmn(inputs)
});
/**
* | output |
* | --- |
* | "Chart" |
*
* @param {Screens_ChartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_chart = /** @type {((inputs?: Screens_ChartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_ChartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_chart(inputs)
	return __en.screens_chart(inputs)
});
/**
* | output |
* | --- |
* | "Copy JSON" |
*
* @param {Screens_Copy_JsonInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_copy_json = /** @type {((inputs?: Screens_Copy_JsonInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Copy_JsonInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_copy_json(inputs)
	return __en.screens_copy_json(inputs)
});
/**
* | output |
* | --- |
* | "Copy Mermaid" |
*
* @param {Screens_Copy_MermaidInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_copy_mermaid = /** @type {((inputs?: Screens_Copy_MermaidInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Copy_MermaidInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_copy_mermaid(inputs)
	return __en.screens_copy_mermaid(inputs)
});
/**
* | output |
* | --- |
* | "Download .bpmn" |
*
* @param {Screens_Download_BpmnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_download_bpmn = /** @type {((inputs?: Screens_Download_BpmnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Download_BpmnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_download_bpmn(inputs)
	return __en.screens_download_bpmn(inputs)
});
/**
* | output |
* | --- |
* | "No screens yet. Every root frame is a screen - add one here or draw a frame on the canvas." |
*
* @param {Screens_EmptyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_empty = /** @type {((inputs?: Screens_EmptyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_EmptyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_empty(inputs)
	return __en.screens_empty(inputs)
});
/**
* | output |
* | --- |
* | "Export image" |
*
* @param {Screens_Export_ImageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_export_image = /** @type {((inputs?: Screens_Export_ImageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Export_ImageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_export_image(inputs)
	return __en.screens_export_image(inputs)
});
/**
* | output |
* | --- |
* | "Export every state side by side as one PNG" |
*
* @param {Screens_Export_Image_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_export_image_title = /** @type {((inputs?: Screens_Export_Image_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_Export_Image_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_export_image_title(inputs)
	return __en.screens_export_image_title(inputs)
});
/**
* | output |
* | --- |
* | "Screens from code" |
*
* @param {Screens_From_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_from_code = /** @type {((inputs?: Screens_From_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_From_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_from_code(inputs)
	return __en.screens_from_code(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer and press L to link it to a screen; double-click a linked layer to follow it." |
*
* @param {Screens_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_hint = /** @type {((inputs?: Screens_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_hint(inputs)
	return __en.screens_hint(inputs)
});
/**
* | output |
* | --- |
* | "Map" |
*
* @param {Screens_MapInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_map = /** @type {((inputs?: Screens_MapInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_MapInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_map(inputs)
	return __en.screens_map(inputs)
});
/**
* | output |
* | --- |
* | "State" |
*
* @param {Screens_StateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_state = /** @type {((inputs?: Screens_StateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_StateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_state(inputs)
	return __en.screens_state(inputs)
});
/**
* | output |
* | --- |
* | "Screens" |
*
* @param {Screens_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const screens_title = /** @type {((inputs?: Screens_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Screens_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.screens_title(inputs)
	return __en.screens_title(inputs)
});
/**
* | output |
* | --- |
* | "Search commands and layers" |
*
* @param {Search_CommandsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const search_commands = /** @type {((inputs?: Search_CommandsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Search_CommandsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.search_commands(inputs)
	return __en.search_commands(inputs)
});
/**
* | output |
* | --- |
* | "Search commands, screens and layers" |
*
* @param {Search_EverythingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const search_everything = /** @type {((inputs?: Search_EverythingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Search_EverythingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.search_everything(inputs)
	return __en.search_everything(inputs)
});
/**
* | output |
* | --- |
* | "Align and distribute selection" |
*
* @param {Selection_ToolbarInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const selection_toolbar = /** @type {((inputs?: Selection_ToolbarInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Selection_ToolbarInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.selection_toolbar(inputs)
	return __en.selection_toolbar(inputs)
});
/**
* | output |
* | --- |
* | "Send" |
*
* @param {SendInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const send = /** @type {((inputs?: SendInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<SendInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.send(inputs)
	return __en.send(inputs)
});
/**
* | output |
* | --- |
* | "Settings" |
*
* @param {SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings = /** @type {((inputs?: SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings(inputs)
	return __en.settings(inputs)
});
/**
* | output |
* | --- |
* | "Coding agents" |
*
* @param {Settings_Agents_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_agents_title = /** @type {((inputs?: Settings_Agents_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Agents_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_agents_title(inputs)
	return __en.settings_agents_title(inputs)
});
/**
* | output |
* | --- |
* | "Install" |
*
* @param {Settings_App_InstallInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_app_install = /** @type {((inputs?: Settings_App_InstallInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_App_InstallInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_app_install(inputs)
	return __en.settings_app_install(inputs)
});
/**
* | output |
* | --- |
* | "Opens .slate files, and starts without a network." |
*
* @param {Settings_App_Install_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_app_install_hint = /** @type {((inputs?: Settings_App_Install_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_App_Install_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_app_install_hint(inputs)
	return __en.settings_app_install_hint(inputs)
});
/**
* | output |
* | --- |
* | "Slate as an app" |
*
* @param {Settings_App_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_app_title = /** @type {((inputs?: Settings_App_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_App_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_app_title(inputs)
	return __en.settings_app_title(inputs)
});
/**
* | output |
* | --- |
* | "Save automatically" |
*
* @param {Settings_AutosaveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_autosave = /** @type {((inputs?: Settings_AutosaveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_AutosaveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_autosave(inputs)
	return __en.settings_autosave(inputs)
});
/**
* | output |
* | --- |
* | "For designs that belong to a project. Every save is a version you can go back to." |
*
* @param {Settings_Autosave_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_autosave_hint = /** @type {((inputs?: Settings_Autosave_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Autosave_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_autosave_hint(inputs)
	return __en.settings_autosave_hint(inputs)
});
/**
* | output |
* | --- |
* | "Autosave interval" |
*
* @param {Settings_Autosave_IntervalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_autosave_interval = /** @type {((inputs?: Settings_Autosave_IntervalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Autosave_IntervalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_autosave_interval(inputs)
	return __en.settings_autosave_interval(inputs)
});
/**
* | output |
* | --- |
* | "Saves this often while there are unsaved changes." |
*
* @param {Settings_Autosave_Interval_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_autosave_interval_hint = /** @type {((inputs?: Settings_Autosave_Interval_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Autosave_Interval_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_autosave_interval_hint(inputs)
	return __en.settings_autosave_interval_hint(inputs)
});
/**
* | output |
* | --- |
* | "{key} saves at any time." |
*
* @param {Settings_Autosave_KeyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_autosave_key = /** @type {((inputs: Settings_Autosave_KeyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Autosave_KeyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_autosave_key(inputs)
	return __en.settings_autosave_key(inputs)
});
/**
* | output |
* | --- |
* | "With Shift" |
*
* @param {Settings_Big_NudgeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_big_nudge = /** @type {((inputs?: Settings_Big_NudgeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Big_NudgeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_big_nudge(inputs)
	return __en.settings_big_nudge(inputs)
});
/**
* | output |
* | --- |
* | "Canvas" |
*
* @param {Settings_Canvas_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_canvas_title = /** @type {((inputs?: Settings_Canvas_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Canvas_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_canvas_title(inputs)
	return __en.settings_canvas_title(inputs)
});
/**
* | output |
* | --- |
* | "Texts in" |
*
* @param {Settings_Code_LanguageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_code_language = /** @type {((inputs?: Settings_Code_LanguageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Code_LanguageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_code_language(inputs)
	return __en.settings_code_language(inputs)
});
/**
* | output |
* | --- |
* | "Used when the codebase has this language, else its default texts. Pages are drawn for the device picked under Preview." |
*
* @param {Settings_Code_Language_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_code_language_hint = /** @type {((inputs?: Settings_Code_Language_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Code_Language_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_code_language_hint(inputs)
	return __en.settings_code_language_hint(inputs)
});
/**
* | output |
* | --- |
* | "Connections" |
*
* @param {Settings_Connections_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_connections_title = /** @type {((inputs?: Settings_Connections_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Connections_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_connections_title(inputs)
	return __en.settings_connections_title(inputs)
});
/**
* | output |
* | --- |
* | "Copy command" |
*
* @param {Settings_Copy_CommandInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_copy_command = /** @type {((inputs?: Settings_Copy_CommandInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Copy_CommandInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_copy_command(inputs)
	return __en.settings_copy_command(inputs)
});
/**
* | output |
* | --- |
* | "Copy message" |
*
* @param {Settings_Copy_MessageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_copy_message = /** @type {((inputs?: Settings_Copy_MessageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Copy_MessageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_copy_message(inputs)
	return __en.settings_copy_message(inputs)
});
/**
* | output |
* | --- |
* | "Copy settings" |
*
* @param {Settings_Copy_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_copy_settings = /** @type {((inputs?: Settings_Copy_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Copy_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_copy_settings(inputs)
	return __en.settings_copy_settings(inputs)
});
/**
* | output |
* | --- |
* | "The sizes you design for, in the preview, the checks and screens drawn from code." |
*
* @param {Settings_Devices_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_devices_hint = /** @type {((inputs?: Settings_Devices_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Devices_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_devices_hint(inputs)
	return __en.settings_devices_hint(inputs)
});
/**
* | output |
* | --- |
* | "Name, width and height" |
*
* @param {Settings_Devices_RowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_devices_row = /** @type {((inputs?: Settings_Devices_RowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Devices_RowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_devices_row(inputs)
	return __en.settings_devices_row(inputs)
});
/**
* | output |
* | --- |
* | "Devices" |
*
* @param {Settings_Devices_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_devices_title = /** @type {((inputs?: Settings_Devices_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Devices_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_devices_title(inputs)
	return __en.settings_devices_title(inputs)
});
/**
* | output |
* | --- |
* | "Display" |
*
* @param {Settings_DisplayInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_display = /** @type {((inputs?: Settings_DisplayInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_DisplayInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_display(inputs)
	return __en.settings_display(inputs)
});
/**
* | output |
* | --- |
* | "Dot grid" |
*
* @param {Settings_Dot_GridInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_dot_grid = /** @type {((inputs?: Settings_Dot_GridInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Dot_GridInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_dot_grid(inputs)
	return __en.settings_dot_grid(inputs)
});
/**
* | output |
* | --- |
* | "Bold" |
*
* @param {Settings_Font_BoldInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_bold = /** @type {((inputs?: Settings_Font_BoldInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_BoldInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_bold(inputs)
	return __en.settings_font_bold(inputs)
});
/**
* | output |
* | --- |
* | "Bold italic" |
*
* @param {Settings_Font_Bold_ItalicInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_bold_italic = /** @type {((inputs?: Settings_Font_Bold_ItalicInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_Bold_ItalicInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_bold_italic(inputs)
	return __en.settings_font_bold_italic(inputs)
});
/**
* | output |
* | --- |
* | "Choose files…" |
*
* @param {Settings_Font_ChooseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_choose = /** @type {((inputs?: Settings_Font_ChooseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_ChooseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_choose(inputs)
	return __en.settings_font_choose(inputs)
});
/**
* | output |
* | --- |
* | "Use Inter" |
*
* @param {Settings_Font_DefaultInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_default = /** @type {((inputs?: Settings_Font_DefaultInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_DefaultInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_default(inputs)
	return __en.settings_font_default(inputs)
});
/**
* | output |
* | --- |
* | "For the editor, pictures and PDFs. Choose the .ttf or .otf files of all styles at once." |
*
* @param {Settings_Font_DescInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_desc = /** @type {((inputs?: Settings_Font_DescInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_DescInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_desc(inputs)
	return __en.settings_font_desc(inputs)
});
/**
* | output |
* | --- |
* | "Italic" |
*
* @param {Settings_Font_ItalicInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_italic = /** @type {((inputs?: Settings_Font_ItalicInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_ItalicInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_italic(inputs)
	return __en.settings_font_italic(inputs)
});
/**
* | output |
* | --- |
* | "Regular" |
*
* @param {Settings_Font_RegularInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_regular = /** @type {((inputs?: Settings_Font_RegularInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_RegularInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_regular(inputs)
	return __en.settings_font_regular(inputs)
});
/**
* | output |
* | --- |
* | "Font" |
*
* @param {Settings_Font_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_font_title = /** @type {((inputs?: Settings_Font_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Font_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_font_title(inputs)
	return __en.settings_font_title(inputs)
});
/**
* | output |
* | --- |
* | "Framework" |
*
* @param {Settings_FrameworkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_framework = /** @type {((inputs?: Settings_FrameworkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_FrameworkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_framework(inputs)
	return __en.settings_framework(inputs)
});
/**
* | output |
* | --- |
* | "What the app is built with. The Library and the inspector only offer the components it has." |
*
* @param {Settings_Framework_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_framework_hint = /** @type {((inputs?: Settings_Framework_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Framework_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_framework_hint(inputs)
	return __en.settings_framework_hint(inputs)
});
/**
* | output |
* | --- |
* | "General" |
*
* @param {Settings_General_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_general_title = /** @type {((inputs?: Settings_General_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_General_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_general_title(inputs)
	return __en.settings_general_title(inputs)
});
/**
* | output |
* | --- |
* | "Git repository" |
*
* @param {Settings_Git_RepoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_git_repo = /** @type {((inputs?: Settings_Git_RepoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Git_RepoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_git_repo(inputs)
	return __en.settings_git_repo(inputs)
});
/**
* | output |
* | --- |
* | "Pushes the saved versions to GitHub, GitLab, Bitbucket or any other git server." |
*
* @param {Settings_Git_Repo_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_git_repo_hint = /** @type {((inputs?: Settings_Git_Repo_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Git_Repo_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_git_repo_hint(inputs)
	return __en.settings_git_repo_hint(inputs)
});
/**
* | output |
* | --- |
* | "Help" |
*
* @param {Settings_Group_HelpInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_group_help = /** @type {((inputs?: Settings_Group_HelpInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Group_HelpInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_group_help(inputs)
	return __en.settings_group_help(inputs)
});
/**
* | output |
* | --- |
* | "{site} · {products}" |
*
* @param {Settings_Jira_ConnectedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_jira_connected = /** @type {((inputs: Settings_Jira_ConnectedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Jira_ConnectedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_jira_connected(inputs)
	return __en.settings_jira_connected(inputs)
});
/**
* | output |
* | --- |
* | "Epics, stories and requirements" |
*
* @param {Settings_Jira_RowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_jira_row = /** @type {((inputs?: Settings_Jira_RowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Jira_RowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_jira_row(inputs)
	return __en.settings_jira_row(inputs)
});
/**
* | output |
* | --- |
* | "Connect your site and see which of them the design covers." |
*
* @param {Settings_Jira_Row_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_jira_row_hint = /** @type {((inputs?: Settings_Jira_Row_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Jira_Row_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_jira_row_hint(inputs)
	return __en.settings_jira_row_hint(inputs)
});
/**
* | output |
* | --- |
* | "Jira and Confluence" |
*
* @param {Settings_Jira_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_jira_title = /** @type {((inputs?: Settings_Jira_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Jira_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_jira_title(inputs)
	return __en.settings_jira_title(inputs)
});
/**
* | output |
* | --- |
* | "Arrow keys" |
*
* @param {Settings_Keyboard_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_keyboard_title = /** @type {((inputs?: Settings_Keyboard_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Keyboard_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_keyboard_title(inputs)
	return __en.settings_keyboard_title(inputs)
});
/**
* | output |
* | --- |
* | "Language" |
*
* @param {Settings_LanguageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_language = /** @type {((inputs?: Settings_LanguageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_LanguageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_language(inputs)
	return __en.settings_language(inputs)
});
/**
* | output |
* | --- |
* | "German" |
*
* @param {Settings_Language_DeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_language_de = /** @type {((inputs?: Settings_Language_DeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Language_DeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_language_de(inputs)
	return __en.settings_language_de(inputs)
});
/**
* | output |
* | --- |
* | "English" |
*
* @param {Settings_Language_EnInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_language_en = /** @type {((inputs?: Settings_Language_EnInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Language_EnInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_language_en(inputs)
	return __en.settings_language_en(inputs)
});
/**
* | output |
* | --- |
* | "Changelog" |
*
* @param {Settings_Link_ChangelogInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_changelog = /** @type {((inputs?: Settings_Link_ChangelogInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_ChangelogInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_changelog(inputs)
	return __en.settings_link_changelog(inputs)
});
/**
* | output |
* | --- |
* | "Documentation" |
*
* @param {Settings_Link_DocsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_docs = /** @type {((inputs?: Settings_Link_DocsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_DocsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_docs(inputs)
	return __en.settings_link_docs(inputs)
});
/**
* | output |
* | --- |
* | "Link labels" |
*
* @param {Settings_Link_LabelsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_labels = /** @type {((inputs?: Settings_Link_LabelsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_LabelsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_labels(inputs)
	return __en.settings_link_labels(inputs)
});
/**
* | output |
* | --- |
* | "Shows on linked layers which screen they lead to." |
*
* @param {Settings_Link_Labels_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_labels_hint = /** @type {((inputs?: Settings_Link_Labels_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_Labels_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_labels_hint(inputs)
	return __en.settings_link_labels_hint(inputs)
});
/**
* | output |
* | --- |
* | "Keyboard shortcuts" |
*
* @param {Settings_Link_ShortcutsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_shortcuts = /** @type {((inputs?: Settings_Link_ShortcutsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_ShortcutsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_shortcuts(inputs)
	return __en.settings_link_shortcuts(inputs)
});
/**
* | output |
* | --- |
* | "Replay introduction" |
*
* @param {Settings_Link_TourInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_link_tour = /** @type {((inputs?: Settings_Link_TourInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Link_TourInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_link_tour(inputs)
	return __en.settings_link_tour(inputs)
});
/**
* | output |
* | --- |
* | "Component look" |
*
* @param {Settings_LookInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_look = /** @type {((inputs?: Settings_LookInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_LookInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_look(inputs)
	return __en.settings_look(inputs)
});
/**
* | output |
* | --- |
* | "As its framework" |
*
* @param {Settings_Look_As_FrameworkInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_look_as_framework = /** @type {((inputs?: Settings_Look_As_FrameworkInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Look_As_FrameworkInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_look_as_framework(inputs)
	return __en.settings_look_as_framework(inputs)
});
/**
* | output |
* | --- |
* | "Shows buttons, fields and other components the way this UI library draws them. The designs keep their own values." |
*
* @param {Settings_Look_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_look_hint = /** @type {((inputs?: Settings_Look_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Look_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_look_hint(inputs)
	return __en.settings_look_hint(inputs)
});
/**
* | output |
* | --- |
* | "For designs whose project has no look of its own." |
*
* @param {Settings_Look_Hint_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_look_hint_project = /** @type {((inputs?: Settings_Look_Hint_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Look_Hint_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_look_hint_project(inputs)
	return __en.settings_look_hint_project(inputs)
});
/**
* | output |
* | --- |
* | "MCP for {label}" |
*
* @param {Settings_Mcp_ForInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_mcp_for = /** @type {((inputs: Settings_Mcp_ForInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Mcp_ForInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_mcp_for(inputs)
	return __en.settings_mcp_for(inputs)
});
/**
* | output |
* | --- |
* | "other agents" |
*
* @param {Settings_Mcp_OtherInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_mcp_other = /** @type {((inputs?: Settings_Mcp_OtherInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Mcp_OtherInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_mcp_other(inputs)
	return __en.settings_mcp_other(inputs)
});
/**
* | output |
* | --- |
* | "The entry most MCP settings files expect." |
*
* @param {Settings_Mcp_Other_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_mcp_other_hint = /** @type {((inputs?: Settings_Mcp_Other_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Mcp_Other_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_mcp_other_hint(inputs)
	return __en.settings_mcp_other_hint(inputs)
});
/**
* | output |
* | --- |
* | "A message for any thread; its agent sets the server up for all agents." |
*
* @param {Settings_Mcp_T3_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_mcp_t3_hint = /** @type {((inputs?: Settings_Mcp_T3_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Mcp_T3_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_mcp_t3_hint(inputs)
	return __en.settings_mcp_t3_hint(inputs)
});
/**
* | output |
* | --- |
* | "Sections of the settings" |
*
* @param {Settings_NavInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_nav = /** @type {((inputs?: Settings_NavInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_NavInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_nav(inputs)
	return __en.settings_nav(inputs)
});
/**
* | output |
* | --- |
* | "Notice changes by others" |
*
* @param {Settings_Notice_ChangesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_notice_changes = /** @type {((inputs?: Settings_Notice_ChangesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Notice_ChangesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_notice_changes(inputs)
	return __en.settings_notice_changes(inputs)
});
/**
* | output |
* | --- |
* | "Looks for a newer version of the open file when you come back to this window." |
*
* @param {Settings_Notice_Changes_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_notice_changes_hint = /** @type {((inputs?: Settings_Notice_Changes_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Notice_Changes_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_notice_changes_hint(inputs)
	return __en.settings_notice_changes_hint(inputs)
});
/**
* | output |
* | --- |
* | "When an agent is done" |
*
* @param {Settings_Notify_AgentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_notify_agent = /** @type {((inputs?: Settings_Notify_AgentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Notify_AgentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_notify_agent(inputs)
	return __en.settings_notify_agent(inputs)
});
/**
* | output |
* | --- |
* | "Shows a system notification. Works with threads in T3 Code." |
*
* @param {Settings_Notify_Agent_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_notify_agent_hint = /** @type {((inputs?: Settings_Notify_Agent_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Notify_Agent_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_notify_agent_hint(inputs)
	return __en.settings_notify_agent_hint(inputs)
});
/**
* | output |
* | --- |
* | "Move layers by" |
*
* @param {Settings_NudgeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_nudge = /** @type {((inputs?: Settings_NudgeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_NudgeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_nudge(inputs)
	return __en.settings_nudge(inputs)
});
/**
* | output |
* | --- |
* | "Open requirements" |
*
* @param {Settings_Open_RequirementsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_open_requirements = /** @type {((inputs?: Settings_Open_RequirementsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Open_RequirementsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_open_requirements(inputs)
	return __en.settings_open_requirements(inputs)
});
/**
* | output |
* | --- |
* | "Kept with the project, for everyone who opens it." |
*
* @param {Settings_Project_DescInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_project_desc = /** @type {((inputs?: Settings_Project_DescInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Project_DescInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_project_desc(inputs)
	return __en.settings_project_desc(inputs)
});
/**
* | output |
* | --- |
* | "Reset" |
*
* @param {Settings_ResetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_reset = /** @type {((inputs?: Settings_ResetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_ResetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_reset(inputs)
	return __en.settings_reset(inputs)
});
/**
* | output |
* | --- |
* | "Reset all settings" |
*
* @param {Settings_Reset_AllInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_reset_all = /** @type {((inputs?: Settings_Reset_AllInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Reset_AllInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_reset_all(inputs)
	return __en.settings_reset_all(inputs)
});
/**
* | output |
* | --- |
* | "The language, theme, font, devices and the settings of projects stay as they are." |
*
* @param {Settings_Reset_All_NoteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_reset_all_note = /** @type {((inputs?: Settings_Reset_All_NoteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Reset_All_NoteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_reset_all_note(inputs)
	return __en.settings_reset_all_note(inputs)
});
/**
* | output |
* | --- |
* | "Reset “{label}”" |
*
* @param {Settings_Reset_OneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_reset_one = /** @type {((inputs: Settings_Reset_OneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Reset_OneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_reset_one(inputs)
	return __en.settings_reset_one(inputs)
});
/**
* | output |
* | --- |
* | "Changes are saved automatically in this browser." |
*
* @param {Settings_Saved_NoteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_saved_note = /** @type {((inputs?: Settings_Saved_NoteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Saved_NoteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_saved_note(inputs)
	return __en.settings_saved_note(inputs)
});
/**
* | output |
* | --- |
* | "Saving" |
*
* @param {Settings_Saving_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_saving_title = /** @type {((inputs?: Settings_Saving_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Saving_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_saving_title(inputs)
	return __en.settings_saving_title(inputs)
});
/**
* | output |
* | --- |
* | "Search settings" |
*
* @param {Settings_SearchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_search = /** @type {((inputs?: Settings_SearchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_SearchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_search(inputs)
	return __en.settings_search(inputs)
});
/**
* | output |
* | --- |
* | "Clear search" |
*
* @param {Settings_Search_ClearInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_search_clear = /** @type {((inputs?: Settings_Search_ClearInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Search_ClearInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_search_clear(inputs)
	return __en.settings_search_clear(inputs)
});
/**
* | output |
* | --- |
* | "No setting matches “{query}”." |
*
* @param {Settings_Search_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_search_none = /** @type {((inputs: Settings_Search_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Search_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_search_none(inputs)
	return __en.settings_search_none(inputs)
});
/**
* | output |
* | --- |
* | "Snap to centers" |
*
* @param {Settings_Snap_CentersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snap_centers = /** @type {((inputs?: Settings_Snap_CentersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Snap_CentersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snap_centers(inputs)
	return __en.settings_snap_centers(inputs)
});
/**
* | output |
* | --- |
* | "While moving and resizing. Hold Alt to place freely." |
*
* @param {Settings_Snap_Centers_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snap_centers_hint = /** @type {((inputs?: Settings_Snap_Centers_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Snap_Centers_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snap_centers_hint(inputs)
	return __en.settings_snap_centers_hint(inputs)
});
/**
* | output |
* | --- |
* | "Snap distance" |
*
* @param {Settings_Snap_DistanceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snap_distance = /** @type {((inputs?: Settings_Snap_DistanceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Snap_DistanceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snap_distance(inputs)
	return __en.settings_snap_distance(inputs)
});
/**
* | output |
* | --- |
* | "Snap to edges" |
*
* @param {Settings_Snap_EdgesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snap_edges = /** @type {((inputs?: Settings_Snap_EdgesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Snap_EdgesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snap_edges(inputs)
	return __en.settings_snap_edges(inputs)
});
/**
* | output |
* | --- |
* | "Edges of the frame and of the layers beside it." |
*
* @param {Settings_Snap_Edges_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snap_edges_hint = /** @type {((inputs?: Settings_Snap_Edges_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Snap_Edges_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snap_edges_hint(inputs)
	return __en.settings_snap_edges_hint(inputs)
});
/**
* | output |
* | --- |
* | "Snapping" |
*
* @param {Settings_SnappingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_snapping = /** @type {((inputs?: Settings_SnappingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_SnappingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_snapping(inputs)
	return __en.settings_snapping(inputs)
});
/**
* | output |
* | --- |
* | "T3 Code" |
*
* @param {Settings_T3Inputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_t3 = /** @type {((inputs?: Settings_T3Inputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_T3Inputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_t3(inputs)
	return __en.settings_t3(inputs)
});
/**
* | output |
* | --- |
* | "Found" |
*
* @param {Settings_T3_FoundInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_t3_found = /** @type {((inputs?: Settings_T3_FoundInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_T3_FoundInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_t3_found(inputs)
	return __en.settings_t3_found(inputs)
});
/**
* | output |
* | --- |
* | "Its agents can work on a design of a project: choose T3 Code in the agent panel." |
*
* @param {Settings_T3_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_t3_hint = /** @type {((inputs?: Settings_T3_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_T3_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_t3_hint(inputs)
	return __en.settings_t3_hint(inputs)
});
/**
* | output |
* | --- |
* | "Not installed" |
*
* @param {Settings_T3_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_t3_missing = /** @type {((inputs?: Settings_T3_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_T3_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_t3_missing(inputs)
	return __en.settings_t3_missing(inputs)
});
/**
* | output |
* | --- |
* | "Edit colors…" |
*
* @param {Settings_Theme_CustomizeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_theme_customize = /** @type {((inputs?: Settings_Theme_CustomizeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Theme_CustomizeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_theme_customize(inputs)
	return __en.settings_theme_customize(inputs)
});
/**
* | output |
* | --- |
* | "Custom takes your own or your company's colors." |
*
* @param {Settings_Theme_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const settings_theme_hint = /** @type {((inputs?: Settings_Theme_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Settings_Theme_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.settings_theme_hint(inputs)
	return __en.settings_theme_hint(inputs)
});
/**
* | output |
* | --- |
* | "As designed" |
*
* @param {Share_As_DesignedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_as_designed = /** @type {((inputs?: Share_As_DesignedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_As_DesignedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_as_designed(inputs)
	return __en.share_as_designed(inputs)
});
/**
* | output |
* | --- |
* | "Include comments" |
*
* @param {Share_CommentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_comments = /** @type {((inputs?: Share_CommentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_CommentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_comments(inputs)
	return __en.share_comments(inputs)
});
/**
* | output |
* | --- |
* | "Copy link" |
*
* @param {Share_CopyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_copy = /** @type {((inputs?: Share_CopyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_CopyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_copy(inputs)
	return __en.share_copy(inputs)
});
/**
* | output |
* | --- |
* | "Share link options" |
*
* @param {Share_Dialog_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_dialog_label = /** @type {((inputs?: Share_Dialog_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Dialog_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_dialog_label(inputs)
	return __en.share_dialog_label(inputs)
});
/**
* | output |
* | --- |
* | "Link is in the address bar" |
*
* @param {Share_In_AddressInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_in_address = /** @type {((inputs?: Share_In_AddressInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_In_AddressInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_in_address(inputs)
	return __en.share_in_address(inputs)
});
/**
* | output |
* | --- |
* | "The whole design travels in the link. Choose what recipients get." |
*
* @param {Share_IntroInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_intro = /** @type {((inputs?: Share_IntroInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_IntroInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_intro(inputs)
	return __en.share_intro(inputs)
});
/**
* | output |
* | --- |
* | "Link copied" |
*
* @param {Share_Link_CopiedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_link_copied = /** @type {((inputs?: Share_Link_CopiedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Link_CopiedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_link_copied(inputs)
	return __en.share_link_copied(inputs)
});
/**
* | output |
* | --- |
* | "Link copied for your local network" |
*
* @param {Share_Link_Copied_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_link_copied_local = /** @type {((inputs?: Share_Link_Copied_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Link_Copied_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_link_copied_local(inputs)
	return __en.share_link_copied_local(inputs)
});
/**
* | output |
* | --- |
* | "Network review link copied ({host})" |
*
* @param {Share_Network_CopiedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_network_copied = /** @type {((inputs: Share_Network_CopiedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Network_CopiedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_network_copied(inputs)
	return __en.share_network_copied(inputs)
});
/**
* | output |
* | --- |
* | "Could not copy the network link" |
*
* @param {Share_Network_FailedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_network_failed = /** @type {((inputs?: Share_Network_FailedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Network_FailedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_network_failed(inputs)
	return __en.share_network_failed(inputs)
});
/**
* | output |
* | --- |
* | "Network sharing is off - start Slate with --host (or HOST=0.0.0.0)" |
*
* @param {Share_Network_OffInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_network_off = /** @type {((inputs?: Share_Network_OffInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Network_OffInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_network_off(inputs)
	return __en.share_network_off(inputs)
});
/**
* | output |
* | --- |
* | "Open in preview play mode" |
*
* @param {Share_PlayInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_play = /** @type {((inputs?: Share_PlayInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_PlayInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_play(inputs)
	return __en.share_play(inputs)
});
/**
* | output |
* | --- |
* | "Play link copied" |
*
* @param {Share_Play_CopiedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_play_copied = /** @type {((inputs?: Share_Play_CopiedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Play_CopiedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_play_copied(inputs)
	return __en.share_play_copied(inputs)
});
/**
* | output |
* | --- |
* | "Play link copied for your local network" |
*
* @param {Share_Play_Copied_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_play_copied_local = /** @type {((inputs?: Share_Play_Copied_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Play_Copied_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_play_copied_local(inputs)
	return __en.share_play_copied_local(inputs)
});
/**
* | output |
* | --- |
* | "Preview size" |
*
* @param {Share_Preview_SizeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_preview_size = /** @type {((inputs?: Share_Preview_SizeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Preview_SizeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_preview_size(inputs)
	return __en.share_preview_size(inputs)
});
/**
* | output |
* | --- |
* | "Read-only review mode" |
*
* @param {Share_ReviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_review = /** @type {((inputs?: Share_ReviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_ReviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_review(inputs)
	return __en.share_review(inputs)
});
/**
* | output |
* | --- |
* | "Review link copied" |
*
* @param {Share_Review_CopiedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_review_copied = /** @type {((inputs?: Share_Review_CopiedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Review_CopiedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_review_copied(inputs)
	return __en.share_review_copied(inputs)
});
/**
* | output |
* | --- |
* | "Review link copied for your local network" |
*
* @param {Share_Review_Copied_LocalInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_review_copied_local = /** @type {((inputs?: Share_Review_Copied_LocalInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_Review_Copied_LocalInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_review_copied_local(inputs)
	return __en.share_review_copied_local(inputs)
});
/**
* | output |
* | --- |
* | "Start screen" |
*
* @param {Share_StartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_start = /** @type {((inputs?: Share_StartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_StartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_start(inputs)
	return __en.share_start(inputs)
});
/**
* | output |
* | --- |
* | "Share this design" |
*
* @param {Share_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const share_title = /** @type {((inputs?: Share_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Share_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.share_title(inputs)
	return __en.share_title(inputs)
});
/**
* | output |
* | --- |
* | "Skip all tips" |
*
* @param {Skip_All_TipsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const skip_all_tips = /** @type {((inputs?: Skip_All_TipsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Skip_All_TipsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.skip_all_tips(inputs)
	return __en.skip_all_tips(inputs)
});
/**
* | output |
* | --- |
* | "Skip to canvas" |
*
* @param {Skip_To_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const skip_to_canvas = /** @type {((inputs?: Skip_To_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Skip_To_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.skip_to_canvas(inputs)
	return __en.skip_to_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Slate source" |
*
* @param {Slate_SourceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const slate_source = /** @type {((inputs?: Slate_SourceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Slate_SourceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.slate_source(inputs)
	return __en.slate_source(inputs)
});
/**
* | output |
* | --- |
* | "Starter prompts" |
*
* @param {Starter_PromptsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const starter_prompts = /** @type {((inputs?: Starter_PromptsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Starter_PromptsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.starter_prompts(inputs)
	return __en.starter_prompts(inputs)
});
/**
* | output |
* | --- |
* | "Stop recording" |
*
* @param {Stop_RecordingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const stop_recording = /** @type {((inputs?: Stop_RecordingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Stop_RecordingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.stop_recording(inputs)
	return __en.stop_recording(inputs)
});
/**
* | output |
* | --- |
* | "Add a step" |
*
* @param {Story_Add_StepInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_add_step = /** @type {((inputs?: Story_Add_StepInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Add_StepInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_add_step(inputs)
	return __en.story_add_step(inputs)
});
/**
* | output |
* | --- |
* | "Add the selected screen, or the next one on the way" |
*
* @param {Story_Add_Step_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_add_step_hint = /** @type {((inputs?: Story_Add_Step_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Add_Step_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_add_step_hint(inputs)
	return __en.story_add_step_hint(inputs)
});
/**
* | output |
* | --- |
* | "As" |
*
* @param {Story_AsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_as = /** @type {((inputs?: Story_AsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_AsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_as(inputs)
	return __en.story_as(inputs)
});
/**
* | output |
* | --- |
* | "a returning customer" |
*
* @param {Story_As_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_as_hint = /** @type {((inputs?: Story_As_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_As_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_as_hint(inputs)
	return __en.story_as_hint(inputs)
});
/**
* | output |
* | --- |
* | "Delete story" |
*
* @param {Story_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_delete = /** @type {((inputs?: Story_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_delete(inputs)
	return __en.story_delete(inputs)
});
/**
* | output |
* | --- |
* | "Delete this story?" |
*
* @param {Story_Delete_AskInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_delete_ask = /** @type {((inputs?: Story_Delete_AskInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Delete_AskInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_delete_ask(inputs)
	return __en.story_delete_ask(inputs)
});
/**
* | output |
* | --- |
* | "Delete" |
*
* @param {Story_Delete_ConfirmInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_delete_confirm = /** @type {((inputs?: Story_Delete_ConfirmInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Delete_ConfirmInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_delete_confirm(inputs)
	return __en.story_delete_confirm(inputs)
});
/**
* | output |
* | --- |
* | "Delete this story" |
*
* @param {Story_Delete_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_delete_hint = /** @type {((inputs?: Story_Delete_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Delete_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_delete_hint(inputs)
	return __en.story_delete_hint(inputs)
});
/**
* | output |
* | --- |
* | "\"{name}\" and its steps are removed. The screens stay." |
*
* @param {Story_Delete_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_delete_text = /** @type {((inputs: Story_Delete_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Delete_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_delete_text(inputs)
	return __en.story_delete_text(inputs)
});
/**
* | output |
* | --- |
* | "Do: what gets them on" |
*
* @param {Story_DoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_do = /** @type {((inputs?: Story_DoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_DoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_do(inputs)
	return __en.story_do(inputs)
});
/**
* | output |
* | --- |
* | "What the person does at step {step}" |
*
* @param {Story_Do_AtInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_do_at = /** @type {((inputs: Story_Do_AtInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Do_AtInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_do_at(inputs)
	return __en.story_do_at(inputs)
});
/**
* | output |
* | --- |
* | "Draw a screen first" |
*
* @param {Story_Draw_FirstInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_draw_first = /** @type {((inputs?: Story_Draw_FirstInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Draw_FirstInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_draw_first(inputs)
	return __en.story_draw_first(inputs)
});
/**
* | output |
* | --- |
* | "Earlier" |
*
* @param {Story_EarlierInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_earlier = /** @type {((inputs?: Story_EarlierInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_EarlierInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_earlier(inputs)
	return __en.story_earlier(inputs)
});
/**
* | output |
* | --- |
* | "Expect: what has to be true here" |
*
* @param {Story_ExpectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_expect = /** @type {((inputs?: Story_ExpectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_ExpectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_expect(inputs)
	return __en.story_expect(inputs)
});
/**
* | output |
* | --- |
* | "What has to be true at step {step}" |
*
* @param {Story_Expect_AtInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_expect_at = /** @type {((inputs: Story_Expect_AtInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Expect_AtInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_expect_at(inputs)
	return __en.story_expect_at(inputs)
});
/**
* | output |
* | --- |
* | "1 gap" |
*
* @param {Story_GapInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_gap = /** @type {((inputs?: Story_GapInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_GapInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_gap(inputs)
	return __en.story_gap(inputs)
});
/**
* | output |
* | --- |
* | "{count} gaps" |
*
* @param {Story_GapsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_gaps = /** @type {((inputs: Story_GapsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_GapsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_gaps(inputs)
	return __en.story_gaps(inputs)
});
/**
* | output |
* | --- |
* | "Go to {name}" |
*
* @param {Story_Go_ToInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_go_to = /** @type {((inputs: Story_Go_ToInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Go_ToInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_go_to(inputs)
	return __en.story_go_to(inputs)
});
/**
* | output |
* | --- |
* | "Later" |
*
* @param {Story_LaterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_later = /** @type {((inputs?: Story_LaterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_LaterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_later(inputs)
	return __en.story_later(inputs)
});
/**
* | output |
* | --- |
* | "Story" |
*
* @param {Story_NameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_name = /** @type {((inputs?: Story_NameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_NameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_name(inputs)
	return __en.story_name(inputs)
});
/**
* | output |
* | --- |
* | "Name" |
*
* @param {Story_Name_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_name_hint = /** @type {((inputs?: Story_Name_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Name_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_name_hint(inputs)
	return __en.story_name_hint(inputs)
});
/**
* | output |
* | --- |
* | "New story" |
*
* @param {Story_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_new = /** @type {((inputs?: Story_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_new(inputs)
	return __en.story_new(inputs)
});
/**
* | output |
* | --- |
* | "No such screen" |
*
* @param {Story_No_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_no_screen = /** @type {((inputs?: Story_No_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_No_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_no_screen(inputs)
	return __en.story_no_screen(inputs)
});
/**
* | output |
* | --- |
* | "Name a goal, then record the way there in the preview." |
*
* @param {Story_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_none = /** @type {((inputs?: Story_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_none(inputs)
	return __en.story_none(inputs)
});
/**
* | output |
* | --- |
* | "Walk through" |
*
* @param {Story_PlayInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_play = /** @type {((inputs?: Story_PlayInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_PlayInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_play(inputs)
	return __en.story_play(inputs)
});
/**
* | output |
* | --- |
* | "Walk through this story in the preview" |
*
* @param {Story_Play_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_play_hint = /** @type {((inputs?: Story_Play_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Play_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_play_hint(inputs)
	return __en.story_play_hint(inputs)
});
/**
* | output |
* | --- |
* | "Record steps" |
*
* @param {Story_RecordInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_record = /** @type {((inputs?: Story_RecordInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_RecordInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_record(inputs)
	return __en.story_record(inputs)
});
/**
* | output |
* | --- |
* | "Record steps by clicking through the preview" |
*
* @param {Story_Record_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_record_hint = /** @type {((inputs?: Story_Record_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Record_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_record_hint(inputs)
	return __en.story_record_hint(inputs)
});
/**
* | output |
* | --- |
* | "Remove this step" |
*
* @param {Story_Remove_StepInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_remove_step = /** @type {((inputs?: Story_Remove_StepInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Remove_StepInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_remove_step(inputs)
	return __en.story_remove_step(inputs)
});
/**
* | output |
* | --- |
* | "Screen of this step" |
*
* @param {Story_ScreenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_screen = /** @type {((inputs?: Story_ScreenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_ScreenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_screen(inputs)
	return __en.story_screen(inputs)
});
/**
* | output |
* | --- |
* | "{name} (missing)" |
*
* @param {Story_Screen_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_screen_missing = /** @type {((inputs: Story_Screen_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Screen_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_screen_missing(inputs)
	return __en.story_screen_missing(inputs)
});
/**
* | output |
* | --- |
* | "So that" |
*
* @param {Story_SoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_so = /** @type {((inputs?: Story_SoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_SoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_so(inputs)
	return __en.story_so(inputs)
});
/**
* | output |
* | --- |
* | "checkout takes seconds" |
*
* @param {Story_So_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_so_hint = /** @type {((inputs?: Story_So_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_So_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_so_hint(inputs)
	return __en.story_so_hint(inputs)
});
/**
* | output |
* | --- |
* | "1 step" |
*
* @param {Story_StepInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_step = /** @type {((inputs?: Story_StepInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_StepInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_step(inputs)
	return __en.story_step(inputs)
});
/**
* | output |
* | --- |
* | "Move step {step} forward" |
*
* @param {Story_Step_EarlierInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_step_earlier = /** @type {((inputs: Story_Step_EarlierInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Step_EarlierInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_step_earlier(inputs)
	return __en.story_step_earlier(inputs)
});
/**
* | output |
* | --- |
* | "Move step {step} back" |
*
* @param {Story_Step_LaterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_step_later = /** @type {((inputs: Story_Step_LaterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Step_LaterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_step_later(inputs)
	return __en.story_step_later(inputs)
});
/**
* | output |
* | --- |
* | "Remove step {step}" |
*
* @param {Story_Step_RemoveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_step_remove = /** @type {((inputs: Story_Step_RemoveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Step_RemoveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_step_remove(inputs)
	return __en.story_step_remove(inputs)
});
/**
* | output |
* | --- |
* | "{count} steps" |
*
* @param {Story_StepsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_steps = /** @type {((inputs: Story_StepsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_StepsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_steps(inputs)
	return __en.story_steps(inputs)
});
/**
* | output |
* | --- |
* | "User stories" |
*
* @param {Story_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_title = /** @type {((inputs?: Story_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_title(inputs)
	return __en.story_title(inputs)
});
/**
* | output |
* | --- |
* | "I want" |
*
* @param {Story_WantInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_want = /** @type {((inputs?: Story_WantInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_WantInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_want(inputs)
	return __en.story_want(inputs)
});
/**
* | output |
* | --- |
* | "to pay with a saved card" |
*
* @param {Story_Want_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const story_want_hint = /** @type {((inputs?: Story_Want_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Story_Want_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.story_want_hint(inputs)
	return __en.story_want_hint(inputs)
});
/**
* | output |
* | --- |
* | "Canvas" |
*
* @param {Tab_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_canvas = /** @type {((inputs?: Tab_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_canvas(inputs)
	return __en.tab_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Slate" |
*
* @param {Tab_CodeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_code = /** @type {((inputs?: Tab_CodeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_CodeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_code(inputs)
	return __en.tab_code(inputs)
});
/**
* | output |
* | --- |
* | "Components" |
*
* @param {Tab_ComponentsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_components = /** @type {((inputs?: Tab_ComponentsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_ComponentsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_components(inputs)
	return __en.tab_components(inputs)
});
/**
* | output |
* | --- |
* | "History" |
*
* @param {Tab_HistoryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_history = /** @type {((inputs?: Tab_HistoryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_HistoryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_history(inputs)
	return __en.tab_history(inputs)
});
/**
* | output |
* | --- |
* | "Icons" |
*
* @param {Tab_IconsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_icons = /** @type {((inputs?: Tab_IconsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_IconsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_icons(inputs)
	return __en.tab_icons(inputs)
});
/**
* | output |
* | --- |
* | "JSONForms" |
*
* @param {Tab_JsonformsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_jsonforms = /** @type {((inputs?: Tab_JsonformsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_JsonformsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_jsonforms(inputs)
	return __en.tab_jsonforms(inputs)
});
/**
* | output |
* | --- |
* | "Library" |
*
* @param {Tab_LibraryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_library = /** @type {((inputs?: Tab_LibraryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_LibraryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_library(inputs)
	return __en.tab_library(inputs)
});
/**
* | output |
* | --- |
* | "Live" |
*
* @param {Tab_LiveInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_live = /** @type {((inputs?: Tab_LiveInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_LiveInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_live(inputs)
	return __en.tab_live(inputs)
});
/**
* | output |
* | --- |
* | "Usage" |
*
* @param {Tab_OverviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_overview = /** @type {((inputs?: Tab_OverviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_OverviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_overview(inputs)
	return __en.tab_overview(inputs)
});
/**
* | output |
* | --- |
* | "Requirements" |
*
* @param {Tab_RequirementsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_requirements = /** @type {((inputs?: Tab_RequirementsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_RequirementsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_requirements(inputs)
	return __en.tab_requirements(inputs)
});
/**
* | output |
* | --- |
* | "Rust" |
*
* @param {Tab_RustInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_rust = /** @type {((inputs?: Tab_RustInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_RustInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_rust(inputs)
	return __en.tab_rust(inputs)
});
/**
* | output |
* | --- |
* | "Screens" |
*
* @param {Tab_ScreensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_screens = /** @type {((inputs?: Tab_ScreensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_ScreensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_screens(inputs)
	return __en.tab_screens(inputs)
});
/**
* | output |
* | --- |
* | "Texts" |
*
* @param {Tab_TextsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_texts = /** @type {((inputs?: Tab_TextsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_TextsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_texts(inputs)
	return __en.tab_texts(inputs)
});
/**
* | output |
* | --- |
* | "Tokens" |
*
* @param {Tab_TokensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tab_tokens = /** @type {((inputs?: Tab_TokensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tab_TokensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tab_tokens(inputs)
	return __en.tab_tokens(inputs)
});
/**
* | output |
* | --- |
* | "Texts and translations" |
*
* @param {Texts_TranslationsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const texts_translations = /** @type {((inputs?: Texts_TranslationsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Texts_TranslationsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.texts_translations(inputs)
	return __en.texts_translations(inputs)
});
/**
* | output |
* | --- |
* | "Theme" |
*
* @param {ThemeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const theme = /** @type {((inputs?: ThemeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ThemeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.theme(inputs)
	return __en.theme(inputs)
});
/**
* | output |
* | --- |
* | "Company theme JSON" |
*
* @param {Theme_Json_AriaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const theme_json_aria = /** @type {((inputs?: Theme_Json_AriaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Theme_Json_AriaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.theme_json_aria(inputs)
	return __en.theme_json_aria(inputs)
});
/**
* | output |
* | --- |
* | "Import or export as JSON" |
*
* @param {Theme_Json_SummaryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const theme_json_summary = /** @type {((inputs?: Theme_Json_SummaryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Theme_Json_SummaryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.theme_json_summary(inputs)
	return __en.theme_json_summary(inputs)
});
/**
* | output |
* | --- |
* | "Theme mode" |
*
* @param {Theme_ModeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const theme_mode = /** @type {((inputs?: Theme_ModeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Theme_ModeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.theme_mode(inputs)
	return __en.theme_mode(inputs)
});
/**
* | output |
* | --- |
* | "Theme and screens" |
*
* @param {Theme_ScreensInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const theme_screens = /** @type {((inputs?: Theme_ScreensInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Theme_ScreensInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.theme_screens(inputs)
	return __en.theme_screens(inputs)
});
/**
* | output |
* | --- |
* | "All layers are already visible" |
*
* @param {Toast_All_VisibleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_all_visible = /** @type {((inputs?: Toast_All_VisibleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_All_VisibleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_all_visible(inputs)
	return __en.toast_all_visible(inputs)
});
/**
* | output |
* | --- |
* | "Could not open: {error}" |
*
* @param {Toast_Could_Not_OpenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_could_not_open = /** @type {((inputs: Toast_Could_Not_OpenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Could_Not_OpenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_could_not_open(inputs)
	return __en.toast_could_not_open(inputs)
});
/**
* | output |
* | --- |
* | "Hid the other layers - Show all layers brings them back" |
*
* @param {Toast_Hid_OthersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_hid_others = /** @type {((inputs?: Toast_Hid_OthersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Hid_OthersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_hid_others(inputs)
	return __en.toast_hid_others(inputs)
});
/**
* | output |
* | --- |
* | "Feature hints will show again when you open Screens, Icons, Live, Checks or the preview" |
*
* @param {Toast_Hints_ResetInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_hints_reset = /** @type {((inputs?: Toast_Hints_ResetInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Hints_ResetInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_hints_reset(inputs)
	return __en.toast_hints_reset(inputs)
});
/**
* | output |
* | --- |
* | "{count} locked" |
*
* @param {Toast_Layers_LockedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_layers_locked = /** @type {((inputs: Toast_Layers_LockedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Layers_LockedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_layers_locked(inputs)
	return __en.toast_layers_locked(inputs)
});
/**
* | output |
* | --- |
* | "{count} unlocked" |
*
* @param {Toast_Layers_UnlockedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_layers_unlocked = /** @type {((inputs: Toast_Layers_UnlockedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Layers_UnlockedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_layers_unlocked(inputs)
	return __en.toast_layers_unlocked(inputs)
});
/**
* | output |
* | --- |
* | "New design - {key} brings the last one back" |
*
* @param {Toast_New_DesignInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_new_design = /** @type {((inputs: Toast_New_DesignInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_New_DesignInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_new_design(inputs)
	return __en.toast_new_design(inputs)
});
/**
* | output |
* | --- |
* | "There are no locked layers" |
*
* @param {Toast_No_LockedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_no_locked = /** @type {((inputs?: Toast_No_LockedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_No_LockedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_no_locked(inputs)
	return __en.toast_no_locked(inputs)
});
/**
* | output |
* | --- |
* | "Opened {name}" |
*
* @param {Toast_Opened_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_opened_file = /** @type {((inputs: Toast_Opened_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Opened_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_opened_file(inputs)
	return __en.toast_opened_file(inputs)
});
/**
* | output |
* | --- |
* | "A copy keeps the layout of the main version - detach the copy to change it" |
*
* @param {Toast_Restored_CopiesInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_restored_copies = /** @type {((inputs?: Toast_Restored_CopiesInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Restored_CopiesInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_restored_copies(inputs)
	return __en.toast_restored_copies(inputs)
});
/**
* | output |
* | --- |
* | "{count} copies keep the layout of the main version - detach the copy to change it" |
*
* @param {Toast_Restored_Copies_ManyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_restored_copies_many = /** @type {((inputs: Toast_Restored_Copies_ManyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Restored_Copies_ManyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_restored_copies_many(inputs)
	return __en.toast_restored_copies_many(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer to hide the others" |
*
* @param {Toast_Select_Hide_OthersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_select_hide_others = /** @type {((inputs?: Toast_Select_Hide_OthersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Select_Hide_OthersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_select_hide_others(inputs)
	return __en.toast_select_hide_others(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer to lock" |
*
* @param {Toast_Select_To_LockInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_select_to_lock = /** @type {((inputs?: Toast_Select_To_LockInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Select_To_LockInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_select_to_lock(inputs)
	return __en.toast_select_to_lock(inputs)
});
/**
* | output |
* | --- |
* | "Showed {count} hidden layers" |
*
* @param {Toast_Showed_HiddenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const toast_showed_hidden = /** @type {((inputs: Toast_Showed_HiddenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Toast_Showed_HiddenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.toast_showed_hidden(inputs)
	return __en.toast_showed_hidden(inputs)
});
/**
* | output |
* | --- |
* | "Comment" |
*
* @param {Tool_CommentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_comment = /** @type {((inputs?: Tool_CommentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_CommentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_comment(inputs)
	return __en.tool_comment(inputs)
});
/**
* | output |
* | --- |
* | "Ellipse" |
*
* @param {Tool_EllipseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_ellipse = /** @type {((inputs?: Tool_EllipseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_EllipseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_ellipse(inputs)
	return __en.tool_ellipse(inputs)
});
/**
* | output |
* | --- |
* | "Frame" |
*
* @param {Tool_FrameInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_frame = /** @type {((inputs?: Tool_FrameInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_FrameInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_frame(inputs)
	return __en.tool_frame(inputs)
});
/**
* | output |
* | --- |
* | "Icon" |
*
* @param {Tool_IconInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_icon = /** @type {((inputs?: Tool_IconInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_IconInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_icon(inputs)
	return __en.tool_icon(inputs)
});
/**
* | output |
* | --- |
* | "Image" |
*
* @param {Tool_ImageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_image = /** @type {((inputs?: Tool_ImageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_ImageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_image(inputs)
	return __en.tool_image(inputs)
});
/**
* | output |
* | --- |
* | "Pan" |
*
* @param {Tool_PanInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_pan = /** @type {((inputs?: Tool_PanInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_PanInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_pan(inputs)
	return __en.tool_pan(inputs)
});
/**
* | output |
* | --- |
* | "Rectangle" |
*
* @param {Tool_RectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_rect = /** @type {((inputs?: Tool_RectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_RectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_rect(inputs)
	return __en.tool_rect(inputs)
});
/**
* | output |
* | --- |
* | "Select" |
*
* @param {Tool_SelectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_select = /** @type {((inputs?: Tool_SelectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_SelectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_select(inputs)
	return __en.tool_select(inputs)
});
/**
* | output |
* | --- |
* | "Tag for the agent" |
*
* @param {Tool_TagInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_tag = /** @type {((inputs?: Tool_TagInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_TagInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_tag(inputs)
	return __en.tool_tag(inputs)
});
/**
* | output |
* | --- |
* | "Text" |
*
* @param {Tool_TextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tool_text = /** @type {((inputs?: Tool_TextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tool_TextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tool_text(inputs)
	return __en.tool_text(inputs)
});
/**
* | output |
* | --- |
* | "Tools" |
*
* @param {ToolsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tools = /** @type {((inputs?: ToolsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<ToolsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tools(inputs)
	return __en.tools(inputs)
});
/**
* | output |
* | --- |
* | "Back" |
*
* @param {Tour_BackInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_back = /** @type {((inputs?: Tour_BackInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_BackInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_back(inputs)
	return __en.tour_back(inputs)
});
/**
* | output |
* | --- |
* | "The canvas is your working area. Pick a tool from the toolbar, then click or drag on the canvas to add layers and arrange your layout." |
*
* @param {Tour_Copy_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_copy_canvas = /** @type {((inputs?: Tour_Copy_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Copy_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_copy_canvas(inputs)
	return __en.tour_copy_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer in the Layers list on the left, or click it on the canvas. The inspector on the right edits its position, size, color and text. On small scree..." |
*
* @param {Tour_Copy_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_copy_layers = /** @type {((inputs?: Tour_Copy_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Copy_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_copy_layers(inputs)
	return __en.tour_copy_layers(inputs)
});
/**
* | output |
* | --- |
* | "Switch between Canvas, Screens and the Library with the tabs at the top. The menu opens, saves and shares designs, and Help has every guide and shortcut." |
*
* @param {Tour_Copy_NavigateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_copy_navigate = /** @type {((inputs?: Tour_Copy_NavigateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Copy_NavigateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_copy_navigate(inputs)
	return __en.tour_copy_navigate(inputs)
});
/**
* | output |
* | --- |
* | "Slate turns your interface into readable .slate files that live beside your code. Here is a quick look around - it takes about 20 seconds." |
*
* @param {Tour_Copy_WelcomeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_copy_welcome = /** @type {((inputs?: Tour_Copy_WelcomeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Copy_WelcomeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_copy_welcome(inputs)
	return __en.tour_copy_welcome(inputs)
});
/**
* | output |
* | --- |
* | "Example project" |
*
* @param {Tour_Example_LabelInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_example_label = /** @type {((inputs?: Tour_Example_LabelInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Example_LabelInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_example_label(inputs)
	return __en.tour_example_label(inputs)
});
/**
* | output |
* | --- |
* | "You are trying Slate with an example project. Explore it freely — create your own project whenever you are ready." |
*
* @param {Tour_Example_NoteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_example_note = /** @type {((inputs?: Tour_Example_NoteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Example_NoteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_example_note(inputs)
	return __en.tour_example_note(inputs)
});
/**
* | output |
* | --- |
* | "Next" |
*
* @param {Tour_NextInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_next = /** @type {((inputs?: Tour_NextInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_NextInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_next(inputs)
	return __en.tour_next(inputs)
});
/**
* | output |
* | --- |
* | "{step} of {total}" |
*
* @param {Tour_ProgressInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_progress = /** @type {((inputs: Tour_ProgressInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_ProgressInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_progress(inputs)
	return __en.tour_progress(inputs)
});
/**
* | output |
* | --- |
* | "Skip tour" |
*
* @param {Tour_SkipInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_skip = /** @type {((inputs?: Tour_SkipInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_SkipInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_skip(inputs)
	return __en.tour_skip(inputs)
});
/**
* | output |
* | --- |
* | "Start designing" |
*
* @param {Tour_StartInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_start = /** @type {((inputs?: Tour_StartInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_StartInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_start(inputs)
	return __en.tour_start(inputs)
});
/**
* | output |
* | --- |
* | "Delete the selected layer" |
*
* @param {Tour_Tip_DeleteInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_delete = /** @type {((inputs?: Tour_Tip_DeleteInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_DeleteInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_delete(inputs)
	return __en.tour_tip_delete(inputs)
});
/**
* | output |
* | --- |
* | "Nudge the selected layer" |
*
* @param {Tour_Tip_NudgeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_nudge = /** @type {((inputs?: Tour_Tip_NudgeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_NudgeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_nudge(inputs)
	return __en.tour_tip_nudge(inputs)
});
/**
* | output |
* | --- |
* | "Hold and drag to pan; scroll to zoom" |
*
* @param {Tour_Tip_PanInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_pan = /** @type {((inputs?: Tour_Tip_PanInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_PanInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_pan(inputs)
	return __en.tour_tip_pan(inputs)
});
/**
* | output |
* | --- |
* | "Preview the design" |
*
* @param {Tour_Tip_PreviewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_preview = /** @type {((inputs?: Tour_Tip_PreviewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_PreviewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_preview(inputs)
	return __en.tour_tip_preview(inputs)
});
/**
* | output |
* | --- |
* | "Draw a rectangle (try F for a frame or T for text)" |
*
* @param {Tour_Tip_RectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_rect = /** @type {((inputs?: Tour_Tip_RectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_RectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_rect(inputs)
	return __en.tour_tip_rect(inputs)
});
/**
* | output |
* | --- |
* | "Replay this tour from Settings → Help" |
*
* @param {Tour_Tip_ReopenInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_reopen = /** @type {((inputs?: Tour_Tip_ReopenInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_ReopenInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_reopen(inputs)
	return __en.tour_tip_reopen(inputs)
});
/**
* | output |
* | --- |
* | "Select a layer" |
*
* @param {Tour_Tip_SelectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_select = /** @type {((inputs?: Tour_Tip_SelectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_SelectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_select(inputs)
	return __en.tour_tip_select(inputs)
});
/**
* | output |
* | --- |
* | "Show every keyboard shortcut" |
*
* @param {Tour_Tip_ShortcutsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_shortcuts = /** @type {((inputs?: Tour_Tip_ShortcutsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_ShortcutsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_shortcuts(inputs)
	return __en.tour_tip_shortcuts(inputs)
});
/**
* | output |
* | --- |
* | "Undo any change" |
*
* @param {Tour_Tip_UndoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_tip_undo = /** @type {((inputs?: Tour_Tip_UndoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Tip_UndoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_tip_undo(inputs)
	return __en.tour_tip_undo(inputs)
});
/**
* | output |
* | --- |
* | "Draw on the canvas" |
*
* @param {Tour_Title_CanvasInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_title_canvas = /** @type {((inputs?: Tour_Title_CanvasInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Title_CanvasInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_title_canvas(inputs)
	return __en.tour_title_canvas(inputs)
});
/**
* | output |
* | --- |
* | "Layers and inspector" |
*
* @param {Tour_Title_LayersInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_title_layers = /** @type {((inputs?: Tour_Title_LayersInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Title_LayersInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_title_layers(inputs)
	return __en.tour_title_layers(inputs)
});
/**
* | output |
* | --- |
* | "Find your way around" |
*
* @param {Tour_Title_NavigateInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_title_navigate = /** @type {((inputs?: Tour_Title_NavigateInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Title_NavigateInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_title_navigate(inputs)
	return __en.tour_title_navigate(inputs)
});
/**
* | output |
* | --- |
* | "Welcome to Slate" |
*
* @param {Tour_Title_WelcomeInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const tour_title_welcome = /** @type {((inputs?: Tour_Title_WelcomeInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Tour_Title_WelcomeInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.tour_title_welcome(inputs)
	return __en.tour_title_welcome(inputs)
});
/**
* | output |
* | --- |
* | "Tracked" |
*
* @param {Track_AlreadyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_already = /** @type {((inputs?: Track_AlreadyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_AlreadyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_already(inputs)
	return __en.track_already(inputs)
});
/**
* | output |
* | --- |
* | "Connect" |
*
* @param {Track_ConnectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_connect = /** @type {((inputs?: Track_ConnectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_ConnectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_connect(inputs)
	return __en.track_connect(inputs)
});
/**
* | output |
* | --- |
* | "See which epics, stories and pages the design covers, and what is missing. Slate only reads." |
*
* @param {Track_Connect_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_connect_hint = /** @type {((inputs?: Track_Connect_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Connect_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_connect_hint(inputs)
	return __en.track_connect_hint(inputs)
});
/**
* | output |
* | --- |
* | "Connect Jira and Confluence" |
*
* @param {Track_Connect_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_connect_title = /** @type {((inputs?: Track_Connect_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Connect_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_connect_title(inputs)
	return __en.track_connect_title(inputs)
});
/**
* | output |
* | --- |
* | "Connected to {site} as {name}." |
*
* @param {Track_ConnectedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_connected = /** @type {((inputs: Track_ConnectedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_ConnectedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_connected(inputs)
	return __en.track_connected(inputs)
});
/**
* | output |
* | --- |
* | "{source} has more items than Slate reads. Track single epics or a JQL query instead." |
*
* @param {Track_CutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_cut = /** @type {((inputs: Track_CutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_CutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_cut(inputs)
	return __en.track_cut(inputs)
});
/**
* | output |
* | --- |
* | "Disconnect" |
*
* @param {Track_DisconnectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_disconnect = /** @type {((inputs?: Track_DisconnectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_DisconnectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_disconnect(inputs)
	return __en.track_disconnect(inputs)
});
/**
* | output |
* | --- |
* | "Search Jira and Confluence" |
*
* @param {Track_FindInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_find = /** @type {((inputs?: Track_FindInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_FindInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_find(inputs)
	return __en.track_find(inputs)
});
/**
* | output |
* | --- |
* | "Nothing found for “{query}”" |
*
* @param {Track_Find_NoneInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_find_none = /** @type {((inputs: Track_Find_NoneInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Find_NoneInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_find_none(inputs)
	return __en.track_find_none(inputs)
});
/**
* | output |
* | --- |
* | "Search epics, projects and pages, or paste a link" |
*
* @param {Track_Find_PlaceholderInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_find_placeholder = /** @type {((inputs?: Track_Find_PlaceholderInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Find_PlaceholderInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_find_placeholder(inputs)
	return __en.track_find_placeholder(inputs)
});
/**
* | output |
* | --- |
* | "Loading…" |
*
* @param {Track_LoadingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_loading = /** @type {((inputs?: Track_LoadingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_LoadingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_loading(inputs)
	return __en.track_loading(inputs)
});
/**
* | output |
* | --- |
* | "{count} more. Search to find them." |
*
* @param {Track_MoreInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_more = /** @type {((inputs: Track_MoreInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_MoreInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_more(inputs)
	return __en.track_more(inputs)
});
/**
* | output |
* | --- |
* | "{count} more groups. Search to find them." |
*
* @param {Track_More_GroupsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_more_groups = /** @type {((inputs: Track_More_GroupsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_More_GroupsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_more_groups(inputs)
	return __en.track_more_groups(inputs)
});
/**
* | output |
* | --- |
* | "Epics, stories and pages are chosen per project. Save this design in a project first." |
*
* @param {Track_Needs_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_needs_project = /** @type {((inputs?: Track_Needs_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Needs_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_needs_project(inputs)
	return __en.track_needs_project(inputs)
});
/**
* | output |
* | --- |
* | "Refresh. Read at {time}" |
*
* @param {Track_Read_AtInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_read_at = /** @type {((inputs: Track_Read_AtInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Read_AtInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_read_at(inputs)
	return __en.track_read_at(inputs)
});
/**
* | output |
* | --- |
* | "Refresh" |
*
* @param {Track_RefreshInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_refresh = /** @type {((inputs?: Track_RefreshInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_RefreshInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_refresh(inputs)
	return __en.track_refresh(inputs)
});
/**
* | output |
* | --- |
* | "Sign in again" |
*
* @param {Track_Sign_In_AgainInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_sign_in_again = /** @type {((inputs?: Track_Sign_In_AgainInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Sign_In_AgainInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_sign_in_again(inputs)
	return __en.track_sign_in_again(inputs)
});
/**
* | output |
* | --- |
* | "Atlassian does not accept your token any more. Tokens expire after a year at most." |
*
* @param {Track_Signed_OutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_signed_out = /** @type {((inputs?: Track_Signed_OutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Signed_OutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_signed_out(inputs)
	return __en.track_signed_out(inputs)
});
/**
* | output |
* | --- |
* | "Stop tracking {source}" |
*
* @param {Track_StopInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_stop = /** @type {((inputs: Track_StopInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_StopInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_stop(inputs)
	return __en.track_stop(inputs)
});
/**
* | output |
* | --- |
* | "Track {source}" |
*
* @param {Track_TypedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_typed = /** @type {((inputs: Track_TypedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_TypedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_typed(inputs)
	return __en.track_typed(inputs)
});
/**
* | output |
* | --- |
* | "Issue with everything below it" |
*
* @param {Track_Typed_IssueInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_typed_issue = /** @type {((inputs?: Track_Typed_IssueInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Typed_IssueInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_typed_issue(inputs)
	return __en.track_typed_issue(inputs)
});
/**
* | output |
* | --- |
* | "Requirements of the page" |
*
* @param {Track_Typed_PageInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_typed_page = /** @type {((inputs?: Track_Typed_PageInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Typed_PageInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_typed_page(inputs)
	return __en.track_typed_page(inputs)
});
/**
* | output |
* | --- |
* | "All open issues of the project" |
*
* @param {Track_Typed_ProjectInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_typed_project = /** @type {((inputs?: Track_Typed_ProjectInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_Typed_ProjectInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_typed_project(inputs)
	return __en.track_typed_project(inputs)
});
/**
* | output |
* | --- |
* | "Jira and Confluence cannot be read: {reason}" |
*
* @param {Track_UnreadableInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const track_unreadable = /** @type {((inputs: Track_UnreadableInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Track_UnreadableInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.track_unreadable(inputs)
	return __en.track_unreadable(inputs)
});
/**
* | output |
* | --- |
* | "UI schema" |
*
* @param {Ui_SchemaInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const ui_schema = /** @type {((inputs?: Ui_SchemaInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Ui_SchemaInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.ui_schema(inputs)
	return __en.ui_schema(inputs)
});
/**
* | output |
* | --- |
* | "Undo" |
*
* @param {UndoInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const undo = /** @type {((inputs?: UndoInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<UndoInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.undo(inputs)
	return __en.undo(inputs)
});
/**
* | output |
* | --- |
* | "Undo history" |
*
* @param {Undo_HistoryInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const undo_history = /** @type {((inputs?: Undo_HistoryInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Undo_HistoryInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.undo_history(inputs)
	return __en.undo_history(inputs)
});
/**
* | output |
* | --- |
* | "Undo {label} ({key})" |
*
* @param {Undo_Named_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const undo_named_title = /** @type {((inputs: Undo_Named_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Undo_Named_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.undo_named_title(inputs)
	return __en.undo_named_title(inputs)
});
/**
* | output |
* | --- |
* | "Undo ({key})" |
*
* @param {Undo_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const undo_title = /** @type {((inputs: Undo_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Undo_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.undo_title(inputs)
	return __en.undo_title(inputs)
});
/**
* | output |
* | --- |
* | "untitled" |
*
* @param {UntitledInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const untitled = /** @type {((inputs?: UntitledInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<UntitledInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.untitled(inputs)
	return __en.untitled(inputs)
});
/**
* | output |
* | --- |
* | "Look for updates" |
*
* @param {Update_AutomaticInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_automatic = /** @type {((inputs?: Update_AutomaticInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_AutomaticInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_automatic(inputs)
	return __en.update_automatic(inputs)
});
/**
* | output |
* | --- |
* | "Once a day. Only the public repository is read, and nothing about you or your designs is sent." |
*
* @param {Update_Automatic_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_automatic_hint = /** @type {((inputs?: Update_Automatic_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Automatic_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_automatic_hint(inputs)
	return __en.update_automatic_hint(inputs)
});
/**
* | output |
* | --- |
* | "Check now" |
*
* @param {Update_CheckInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_check = /** @type {((inputs?: Update_CheckInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_CheckInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_check(inputs)
	return __en.update_check(inputs)
});
/**
* | output |
* | --- |
* | "Checked {time}" |
*
* @param {Update_Checked_AtInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_checked_at = /** @type {((inputs: Update_Checked_AtInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Checked_AtInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_checked_at(inputs)
	return __en.update_checked_at(inputs)
});
/**
* | output |
* | --- |
* | "Checking…" |
*
* @param {Update_CheckingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_checking = /** @type {((inputs?: Update_CheckingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_CheckingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_checking(inputs)
	return __en.update_checking(inputs)
});
/**
* | output |
* | --- |
* | "Downloading the new version…" |
*
* @param {Update_DownloadingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_downloading = /** @type {((inputs?: Update_DownloadingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_DownloadingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_downloading(inputs)
	return __en.update_downloading(inputs)
});
/**
* | output |
* | --- |
* | "This browser does not let Slate replace its own file. Save the download over this file, then reload:" |
*
* @param {Update_How_DownloadInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_how_download = /** @type {((inputs?: Update_How_DownloadInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_How_DownloadInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_how_download(inputs)
	return __en.update_how_download(inputs)
});
/**
* | output |
* | --- |
* | "Slate replaces the file it was opened from. The browser asks for it once, so choose this file:" |
*
* @param {Update_How_PickInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_how_pick = /** @type {((inputs?: Update_How_PickInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_How_PickInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_how_pick(inputs)
	return __en.update_how_pick(inputs)
});
/**
* | output |
* | --- |
* | "Later" |
*
* @param {Update_LaterInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_later = /** @type {((inputs?: Update_LaterInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_LaterInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_later(inputs)
	return __en.update_later(inputs)
});
/**
* | output |
* | --- |
* | "What is new is not written down for this version." |
*
* @param {Update_No_NewsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_no_news = /** @type {((inputs?: Update_No_NewsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_No_NewsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_no_news(inputs)
	return __en.update_no_news(inputs)
});
/**
* | output |
* | --- |
* | "Nothing was changed. Choose the file and allow changing it to update." |
*
* @param {Update_Not_AllowedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_not_allowed = /** @type {((inputs?: Update_Not_AllowedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Not_AllowedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_not_allowed(inputs)
	return __en.update_not_allowed(inputs)
});
/**
* | output |
* | --- |
* | "Update now" |
*
* @param {Update_NowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_now = /** @type {((inputs?: Update_NowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_NowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_now(inputs)
	return __en.update_now(inputs)
});
/**
* | output |
* | --- |
* | "A new version of Slate is ready: {date}. Update it with the button at the top." |
*
* @param {Update_ReadyInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_ready = /** @type {((inputs: Update_ReadyInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_ReadyInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_ready(inputs)
	return __en.update_ready(inputs)
});
/**
* | output |
* | --- |
* | "Reload" |
*
* @param {Update_ReloadInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_reload = /** @type {((inputs?: Update_ReloadInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_ReloadInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_reload(inputs)
	return __en.update_reload(inputs)
});
/**
* | output |
* | --- |
* | "This design is too big for the browser to keep. Save it, then reload." |
*
* @param {Update_Save_FirstInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_save_first = /** @type {((inputs?: Update_Save_FirstInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Save_FirstInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_save_first(inputs)
	return __en.update_save_first(inputs)
});
/**
* | output |
* | --- |
* | "Updates" |
*
* @param {Update_SettingsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_settings = /** @type {((inputs?: Update_SettingsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_SettingsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_settings(inputs)
	return __en.update_settings(inputs)
});
/**
* | output |
* | --- |
* | "Update…" |
*
* @param {Update_ShowInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_show = /** @type {((inputs?: Update_ShowInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_ShowInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_show(inputs)
	return __en.update_show(inputs)
});
/**
* | output |
* | --- |
* | "Get updates from" |
*
* @param {Update_SourceInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_source = /** @type {((inputs?: Update_SourceInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_SourceInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_source(inputs)
	return __en.update_source(inputs)
});
/**
* | output |
* | --- |
* | "Branch of the updates" |
*
* @param {Update_Source_BranchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_source_branch = /** @type {((inputs?: Update_Source_BranchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Source_BranchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_source_branch(inputs)
	return __en.update_source_branch(inputs)
});
/**
* | output |
* | --- |
* | "A public git repository and the branch with the built files. Leave them empty for the original." |
*
* @param {Update_Source_HintInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_source_hint = /** @type {((inputs?: Update_Source_HintInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Source_HintInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_source_hint(inputs)
	return __en.update_source_hint(inputs)
});
/**
* | output |
* | --- |
* | "Git address of the updates" |
*
* @param {Update_Source_UrlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_source_url = /** @type {((inputs?: Update_Source_UrlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Source_UrlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_source_url(inputs)
	return __en.update_source_url(inputs)
});
/**
* | output |
* | --- |
* | "A new version is ready" |
*
* @param {Update_State_AvailableInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_state_available = /** @type {((inputs?: Update_State_AvailableInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_State_AvailableInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_state_available(inputs)
	return __en.update_state_available(inputs)
});
/**
* | output |
* | --- |
* | "Up to date" |
*
* @param {Update_State_CurrentInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_state_current = /** @type {((inputs?: Update_State_CurrentInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_State_CurrentInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_state_current(inputs)
	return __en.update_state_current(inputs)
});
/**
* | output |
* | --- |
* | "Not checked yet" |
*
* @param {Update_State_UnknownInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_state_unknown = /** @type {((inputs?: Update_State_UnknownInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_State_UnknownInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_state_unknown(inputs)
	return __en.update_state_unknown(inputs)
});
/**
* | output |
* | --- |
* | "Downloaded. Move it over the old file, then reload." |
*
* @param {Update_Then_ReloadInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_then_reload = /** @type {((inputs?: Update_Then_ReloadInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Then_ReloadInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_then_reload(inputs)
	return __en.update_then_reload(inputs)
});
/**
* | output |
* | --- |
* | "Update Slate" |
*
* @param {Update_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_title = /** @type {((inputs?: Update_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_title(inputs)
	return __en.update_title(inputs)
});
/**
* | output |
* | --- |
* | "A page cannot read this repository. Use a public one on GitHub, GitLab or Bitbucket Cloud." |
*
* @param {Update_Trouble_HostInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_trouble_host = /** @type {((inputs?: Update_Trouble_HostInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Trouble_HostInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_trouble_host(inputs)
	return __en.update_trouble_host(inputs)
});
/**
* | output |
* | --- |
* | "The download is not complete, or the version is just being published. Try again in a few minutes." |
*
* @param {Update_Trouble_MismatchInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_trouble_mismatch = /** @type {((inputs?: Update_Trouble_MismatchInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Trouble_MismatchInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_trouble_mismatch(inputs)
	return __en.update_trouble_mismatch(inputs)
});
/**
* | output |
* | --- |
* | "No version of Slate was found there. Check the address and the branch, and that the repository is public." |
*
* @param {Update_Trouble_MissingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_trouble_missing = /** @type {((inputs?: Update_Trouble_MissingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Trouble_MissingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_trouble_missing(inputs)
	return __en.update_trouble_missing(inputs)
});
/**
* | output |
* | --- |
* | "The repository could not be reached. Try again later." |
*
* @param {Update_Trouble_OfflineInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_trouble_offline = /** @type {((inputs?: Update_Trouble_OfflineInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Trouble_OfflineInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_trouble_offline(inputs)
	return __en.update_trouble_offline(inputs)
});
/**
* | output |
* | --- |
* | "Version" |
*
* @param {Update_VersionInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_version = /** @type {((inputs?: Update_VersionInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_VersionInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_version(inputs)
	return __en.update_version(inputs)
});
/**
* | output |
* | --- |
* | "From the version of {from} to the one of {to}." |
*
* @param {Update_VersionsInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_versions = /** @type {((inputs: Update_VersionsInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_VersionsInputs, { locale?: "en" | "de" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_versions(inputs)
	return __en.update_versions(inputs)
});
/**
* | output |
* | --- |
* | "Replacing the file…" |
*
* @param {Update_WritingInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_writing = /** @type {((inputs?: Update_WritingInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_WritingInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_writing(inputs)
	return __en.update_writing(inputs)
});
/**
* | output |
* | --- |
* | "That is not the file this page was opened from. Nothing was changed." |
*
* @param {Update_Wrong_FileInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const update_wrong_file = /** @type {((inputs?: Update_Wrong_FileInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Update_Wrong_FileInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.update_wrong_file(inputs)
	return __en.update_wrong_file(inputs)
});
/**
* | output |
* | --- |
* | "Web app URL" |
*
* @param {Web_App_UrlInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const web_app_url = /** @type {((inputs?: Web_App_UrlInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Web_App_UrlInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.web_app_url(inputs)
	return __en.web_app_url(inputs)
});
/**
* | output |
* | --- |
* | "What's new" |
*
* @param {Whats_NewInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const whats_new = /** @type {((inputs?: Whats_NewInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Whats_NewInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.whats_new(inputs)
	return __en.whats_new(inputs)
});
/**
* | output |
* | --- |
* | "Close what's new" |
*
* @param {Whats_New_CloseInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const whats_new_close = /** @type {((inputs?: Whats_New_CloseInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Whats_New_CloseInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.whats_new_close(inputs)
	return __en.whats_new_close(inputs)
});
/**
* | output |
* | --- |
* | "Slate was updated" |
*
* @param {Whats_New_UpdatedInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const whats_new_updated = /** @type {((inputs?: Whats_New_UpdatedInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Whats_New_UpdatedInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.whats_new_updated(inputs)
	return __en.whats_new_updated(inputs)
});
/**
* | output |
* | --- |
* | "Zoom in" |
*
* @param {Zoom_InInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const zoom_in = /** @type {((inputs?: Zoom_InInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Zoom_InInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.zoom_in(inputs)
	return __en.zoom_in(inputs)
});
/**
* | output |
* | --- |
* | "Zoom in (+)" |
*
* @param {Zoom_In_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const zoom_in_title = /** @type {((inputs?: Zoom_In_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Zoom_In_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.zoom_in_title(inputs)
	return __en.zoom_in_title(inputs)
});
/**
* | output |
* | --- |
* | "Zoom out" |
*
* @param {Zoom_OutInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const zoom_out = /** @type {((inputs?: Zoom_OutInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Zoom_OutInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.zoom_out(inputs)
	return __en.zoom_out(inputs)
});
/**
* | output |
* | --- |
* | "Zoom out (-)" |
*
* @param {Zoom_Out_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const zoom_out_title = /** @type {((inputs?: Zoom_Out_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Zoom_Out_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.zoom_out_title(inputs)
	return __en.zoom_out_title(inputs)
});
/**
* | output |
* | --- |
* | "Zoom to 100%" |
*
* @param {Zoom_Reset_TitleInputs} inputs
* @param {{ locale?: "en" | "de" }} options
* @returns {LocalizedString}
*/
export const zoom_reset_title = /** @type {((inputs?: Zoom_Reset_TitleInputs, options?: { locale?: "en" | "de" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Zoom_Reset_TitleInputs, { locale?: "en" | "de" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "de") return __de.zoom_reset_title(inputs)
	return __en.zoom_reset_title(inputs)
});
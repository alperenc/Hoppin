# Room reflectively creates the generated database implementation via its no-arg constructor.
# Current R8 stripped WorkDatabase_Impl.<init>() despite the library name keep rule.
-keep class * extends androidx.room.RoomDatabase { public <init>(); }

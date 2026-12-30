# Project Tracker

Project Tracker organizes work into prioritized Projects and Steps, with Timers for tracking time spent on work.

## Language

**Project**:
A collection of prioritized work and its **Steps**.

**Step**:
A unit of work within a **Project**.

**Timer**:
A record of time spent on a **Step**. Any number of Timers may run concurrently. Each Timer accumulates time independently, and starting, pausing, resuming, resetting, or deleting one Timer does not implicitly change another.

**Check-in**:
A prompt to confirm that a running **Timer** still reflects active work. If unanswered after the grace period, the Timer pauses; the person can resume it or leave it paused, and may choose whether away time counts.

**Check-in disabled**:
A Timer setting that skips check-in prompts and their automatic pause, allowing the Timer to run continuously.

**Page-hide pause**:
A best-effort authenticated keepalive pause sent for every running **Timer** when the browser page hides or closes. This is separate from the **Check-in** grace-period pause and includes Timers with **Check-in disabled**; delivery is not guaranteed.

package uz.usta360.app.measure;

import java.util.Objects;

/** What the native controls show; built on the GL thread, applied on the UI thread only when it changed. */
final class UiState {

    final String status;
    final String instruction;
    final String total;
    final String accuracy;
    final boolean canAdd;
    final boolean canUndo;
    final boolean canFinish;
    final boolean showStep;

    UiState(String status, String instruction, String total, String accuracy, boolean canAdd, boolean canUndo, boolean canFinish, boolean showStep) {
        this.status = status;
        this.instruction = instruction;
        this.total = total;
        this.accuracy = accuracy;
        this.canAdd = canAdd;
        this.canUndo = canUndo;
        this.canFinish = canFinish;
        this.showStep = showStep;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UiState)) return false;
        UiState s = (UiState) o;
        return canAdd == s.canAdd && canUndo == s.canUndo && canFinish == s.canFinish && showStep == s.showStep
            && Objects.equals(status, s.status) && Objects.equals(instruction, s.instruction)
            && Objects.equals(total, s.total) && Objects.equals(accuracy, s.accuracy);
    }

    @Override
    public int hashCode() {
        return Objects.hash(status, instruction, total, accuracy, canAdd, canUndo, canFinish, showStep);
    }
}

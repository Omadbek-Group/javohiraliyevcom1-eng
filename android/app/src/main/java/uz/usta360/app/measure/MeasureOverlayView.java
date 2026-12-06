package uz.usta360.app.measure;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;

/** Draws measurement lines, points, labels and the center reticle on top of the camera image. */
public class MeasureOverlayView extends View {

    private static final int ORANGE = 0xFFF26A1B;
    private static final int NAVY_PILL = 0xE613233F;

    private final float dp;
    private final Paint lineShadow = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint liveLine = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint dotOuter = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint dotInner = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint reticle = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint miniBg = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint miniLine = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();
    private OverlayFrame frame;

    public MeasureOverlayView(Context context, AttributeSet attrs) {
        super(context, attrs);
        dp = context.getResources().getDisplayMetrics().density;
        lineShadow.setStyle(Paint.Style.STROKE);
        lineShadow.setStrokeWidth(5 * dp);
        lineShadow.setStrokeCap(Paint.Cap.ROUND);
        lineShadow.setColor(0x66000000);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeWidth(3 * dp);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setColor(0xFFFFFFFF);
        liveLine.set(line);
        liveLine.setColor(ORANGE);
        liveLine.setPathEffect(new DashPathEffect(new float[] { 8 * dp, 6 * dp }, 0));
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(0x33F26A1B);
        dotOuter.setColor(0xFFFFFFFF);
        dotInner.setColor(ORANGE);
        reticle.setStyle(Paint.Style.STROKE);
        reticle.setStrokeWidth(2.5f * dp);
        pill.setColor(NAVY_PILL);
        text.setColor(0xFFFFFFFF);
        text.setTextSize(14 * dp);
        text.setFakeBoldText(true);
        text.setTextAlign(Paint.Align.CENTER);
        miniBg.setColor(0x8013233F);
        miniLine.setStyle(Paint.Style.STROKE);
        miniLine.setStrokeWidth(1.6f * dp);
        miniLine.setStrokeCap(Paint.Cap.ROUND);
        miniLine.setColor(0xF2FFFFFF);
    }

    /** Called on the UI thread with a fresh snapshot. */
    void setFrame(OverlayFrame next) {
        frame = next;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (frame != null) drawFrame(canvas, frame);
    }

    /** Draws a frame onto any canvas (also used to burn the overlay into the saved snapshot). */
    void drawFrame(Canvas canvas, OverlayFrame f) {
        if (f.polygon != null && f.polygon.length >= 6) drawPolygon(canvas, f.polygon);
        for (OverlayFrame.Line l : f.lines) {
            canvas.drawLine(l.ax, l.ay, l.bx, l.by, lineShadow);
            canvas.drawLine(l.ax, l.ay, l.bx, l.by, l.live ? liveLine : line);
        }
        for (float[] d : f.dots) {
            canvas.drawCircle(d[0], d[1], 7 * dp, dotOuter);
            canvas.drawCircle(d[0], d[1], 4.5f * dp, dotInner);
        }
        for (OverlayFrame.Line l : f.lines) {
            if (l.label != null) drawLabel(canvas, l.label, (l.ax + l.bx) / 2f, (l.ay + l.by) / 2f);
        }
        if (f.miniBox != null) drawMini(canvas, f);
        if (f.showReticle) drawReticle(canvas, f);
    }

    private void drawMini(Canvas canvas, OverlayFrame f) {
        rect.set(f.miniBox[0], f.miniBox[1], f.miniBox[2], f.miniBox[3]);
        canvas.drawRoundRect(rect, 14 * dp, 14 * dp, miniBg);
        for (float[] s : f.mini) canvas.drawLine(s[0], s[1], s[2], s[3], miniLine);
    }

    private void drawPolygon(Canvas canvas, float[] p) {
        path.reset();
        path.moveTo(p[0], p[1]);
        for (int i = 2; i + 1 < p.length; i += 2) path.lineTo(p[i], p[i + 1]);
        path.close();
        canvas.drawPath(path, fill);
    }

    private void drawLabel(Canvas canvas, String label, float cx, float cy) {
        float w = text.measureText(label) + 20 * dp;
        float h = 28 * dp;
        rect.set(cx - w / 2f, cy - h / 2f, cx + w / 2f, cy + h / 2f);
        canvas.drawRoundRect(rect, h / 2f, h / 2f, pill);
        canvas.drawText(label, cx, cy - (text.descent() + text.ascent()) / 2f, text);
    }

    private void drawReticle(Canvas canvas, OverlayFrame f) {
        reticle.setColor(f.reticleActive ? ORANGE : 0xB3FFFFFF);
        float r = (f.reticleActive ? 16 : 20) * dp;
        canvas.drawCircle(f.reticleX, f.reticleY, r, reticle);
        canvas.drawCircle(f.reticleX, f.reticleY, 2.5f * dp, f.reticleActive ? dotInner : dotOuter);
    }
}

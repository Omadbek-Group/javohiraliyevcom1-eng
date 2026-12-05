package uz.usta360.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import uz.usta360.app.gallery.UstaGalleryPlugin;
import uz.usta360.app.measure.UstaMeasurePlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts
        registerPlugin(UstaMeasurePlugin.class);
        registerPlugin(UstaGalleryPlugin.class);
        super.onCreate(savedInstanceState);
    }
}

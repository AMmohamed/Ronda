package io.github.ammohamed.ronda;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Taille de police Android au-delà de laquelle on n'agrandit plus le texte du jeu :
    // au-delà, cadres et cartes ne tiennent plus sur l'écran.
    private static final int MAX_TEXT_ZOOM = 115;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebSettings ws = getBridge().getWebView().getSettings();
            int zoom = Math.round(getResources().getConfiguration().fontScale * 100);
            ws.setTextZoom(Math.min(Math.max(zoom, 100), MAX_TEXT_ZOOM));
        }
    }
}

package uz.usta360.app.gallery;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import org.junit.Test;

public class GalleryRequestTest {

    @Test
    public void validatesSourceKindAndMime() {
        assertNull(GalleryRequest.validate("AAAA", null, "image/png", "image"));
        assertNull(GalleryRequest.validate(null, "/data/x.mp4", "video/mp4", "video"));
        assertNotNull(GalleryRequest.validate(null, null, "image/png", "image"));
        assertNotNull(GalleryRequest.validate("AAAA", "/x", "image/png", "image"));
        assertNotNull(GalleryRequest.validate("AAAA", null, "video/mp4", "image"));
        assertNotNull(GalleryRequest.validate("AAAA", null, "image/png", "document"));
        assertNotNull(GalleryRequest.validate("AAAA", null, null, "image"));
    }

    @Test
    public void sanitizesNamesAndAddsExtension() {
        assertEquals("tour 1.mp4", GalleryRequest.safeName("tour/1", "video/mp4"));
        assertEquals("Xona.jpg", GalleryRequest.safeName("Xona.JPG".replace("JPG", "jpg"), "image/jpeg"));
        assertEquals("usta360.png", GalleryRequest.safeName("  ", "image/png"));
        assertEquals("kadr.png", GalleryRequest.safeName("kadr", "image/png"));
        assertTrue(GalleryRequest.safeName(new String(new char[200]).replace('\0', 'a'), "image/png").length() <= 80);
        assertEquals("bin", GalleryRequest.extensionFor(null));
        assertEquals("gif", GalleryRequest.extensionFor("image/gif"));
    }

    @Test
    public void stripsFileScheme() {
        assertEquals("/data/user/0/x.png", GalleryRequest.stripFileScheme("file:///data/user/0/x.png"));
        assertEquals("/a/b", GalleryRequest.stripFileScheme("/a/b"));
    }

    @Test
    public void uniqueFileAddsCounter() throws IOException {
        File dir = Files.createTempDirectory("gallery").toFile();
        try {
            File first = GalleryRequest.uniqueFile(dir, "a.png");
            assertEquals("a.png", first.getName());
            assertTrue(first.createNewFile());
            assertEquals("a (2).png", GalleryRequest.uniqueFile(dir, "a.png").getName());
            assertTrue(first.delete());
        } finally {
            assertTrue(dir.delete());
        }
    }
}
